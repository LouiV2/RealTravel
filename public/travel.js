const $ = selector => document.querySelector(selector);
const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);
const external = (url, label) => `<a class="outline" href="${escape(url)}" target="_blank" rel="noopener">${label}</a>`;
const googleSearchUrl = (query, category = 'search') =>
  `https://www.google.com/${category}?q=${encodeURIComponent(query)}`;
const maps = query => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
const googlePlaceStop = /^google-place:([A-Za-z0-9_-]+)$/;

function googlePlaceMap(id, query = 'Saved place') {
  const url = new URL(maps(query));
  url.searchParams.set('query_place_id', id);
  return url.href;
}

function googleDirections(destination, placeId) {
  const url = new URL('https://www.google.com/maps/dir/');
  url.search = new URLSearchParams({ api: '1', destination, dir_action: 'navigate' });
  if (placeId) url.searchParams.set('destination_place_id', placeId);
  return url.href;
}

function itineraryDirections(plan, destination) {
  const id = googlePlaceStop.exec(plan)?.[1];
  const query = `${id ? 'Saved place' : plan}, ${destination}`;
  return `<span class="stop-directions">${external(googleDirections(query, id), 'Get directions')}</span>`;
}

function mapZoomButton(plan, query = '') {
  return `<button type="button" class="outline" data-map-stop="${escape(plan)}" data-map-query="${escape(query)}" aria-controls="journey-map-frame" aria-pressed="false">Zoom in on map</button>`;
}

function itineraryStop(plan, destination, { curated = false, canZoom = false } = {}) {
  const id = googlePlaceStop.exec(plan)?.[1];
  const query = `${id ? 'Saved place' : plan}, ${destination}`;
  const mapAction = canZoom
    ? mapZoomButton(plan)
    : itineraryDirections(plan, destination);
  if (!id && !curated) return `<div class="itinerary-stop-details"><strong>${escape(plan)}</strong><div class="stop-actions">${mapAction}</div></div>`;
  const url = id ? googlePlaceMap(id, query) : maps(query);
  return `<div class="itinerary-stop-details">
    <a href="${escape(url)}" target="_blank" rel="noopener" ${id ? `data-google-place="${id}"` : ''}>${id ? 'View saved place' : escape(plan)}</a>
    <span class="itinerary-stop-location" data-place-address>${escape(destination)}</span>
    ${id ? '<div class="itinerary-stop-credit"><small translate="no">Google Maps</small><small data-place-credits hidden></small></div>' : ''}
    <div class="stop-actions">
      ${mapAction}
      <div class="stop-photos" data-photo-place="${id || ''}" data-photo-name="${id ? '' : escape(plan)}" data-photo-destination="${escape(destination)}">
        <button class="outline" type="button" aria-expanded="false">Browse photos</button>
        <div class="stop-photo-content" hidden></div>
      </div>
    </div>
  </div>`;
}
const keyFor = place => place.name.toLowerCase();
const streetViewLocations = {
  'chiang mai': ['18.7877,98.9931', '18.7884,98.9857', '18.8008,98.9673', '18.7825,99.0017'],
  krabi: ['8.0863,98.9063', '8.0361,98.8225', '8.0433,98.8400', '8.0638,98.7520'],
  paris: ['48.8606,2.3376', '48.8530,2.3499', '48.8738,2.2950', '48.8656,2.3212'],
  tokyo: ['35.6595,139.7005', '35.6812,139.7671', '35.6909,139.7003', '35.7148,139.7967'],
  lima: ['-12.1211,-77.0298'],
  'cape town': ['-33.9070,18.4207', '-33.9249,18.4241', '-33.9500,18.3770', '-33.9180,18.3850']
};
const streetViewContexts = {
  'chiang mai': 'Chiang Mai, Thailand',
  beijing: 'Beijing, China',
  krabi: 'Krabi, Thailand',
  paris: 'Paris, France',
  tokyo: 'Tokyo, Japan',
  'cape town': 'Cape Town, South Africa'
};
const lastStreetViewLocations = new Map();
let googleMapsEmbedApiKeyPromise;
let googleMapsApiPromise;
let googlePlacesLibraryPromise;
let googleMapsCallbackId = 0;
let records;
try {
  records = new Map(JSON.parse(localStorage.getItem('realtravel-v1') || '[]'));
} catch {
  records = new Map();
}

function recordFor(place) {
  return records.get(keyFor(place)) ?? { name: place.name, plans: [], reviews: [] };
}

function save(place, record) {
  saveTripRecords(new Map(records).set(keyFor(place), record));
}

function saveTripRecords(next) {
  localStorage.setItem('realtravel-v1', JSON.stringify([...next]));
  records = next;
}

function randomStreetViewLocation(place) {
  const city = place.name.split(',')[0].trim().toLowerCase();
  const locations = streetViewLocations[city];
  if (!locations) return null;

  const previous = lastStreetViewLocations.get(city);
  const choices = previous ? locations.filter(location => location !== previous) : locations;
  const location = choices[Math.floor(Math.random() * choices.length)];
  lastStreetViewLocations.set(city, location);
  return location;
}

function streetViewContext(place) {
  const city = place.name.split(',')[0].trim().toLowerCase();
  return streetViewContexts[city] || [place.name, place.country].filter(Boolean).join(', ');
}

function getGoogleMapsEmbedApiKey() {
  if (!googleMapsEmbedApiKeyPromise) {
    googleMapsEmbedApiKeyPromise = fetch('/api/config')
      .then(async response => {
        if (!response.ok) throw new Error(`Street View settings returned ${response.status}.`);
        const config = await response.json();
        if (typeof config.googleMapsEmbedApiKey !== 'string') {
          throw new Error('Street View settings are invalid.');
        }
        return config.googleMapsEmbedApiKey;
      })
      .catch(error => {
        googleMapsEmbedApiKeyPromise = null;
        throw error;
      });
  }
  return googleMapsEmbedApiKeyPromise;
}

function withTimeout(promise, duration, message) {
  let timeoutId;
  const timeout = new Promise((resolve, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), duration);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
}

function loadGoogleMapsApi(apiKey) {
  if (window.google && window.google.maps && window.google.maps.importLibrary) {
    return Promise.resolve(window.google.maps);
  }
  if (!googleMapsApiPromise) {
    googleMapsApiPromise = new Promise((resolve, reject) => {
      const callbackName = `realTravelGoogleMapsLoaded${++googleMapsCallbackId}`;
      const script = document.createElement('script');
      let settled = false;
      const timeoutId = setTimeout(() => {
        if (settled) return;
        settled = true;
        googleMapsApiPromise = null;
        reject(new Error('Loading Google Maps timed out. Check that Maps JavaScript API is enabled and allowed for this key.'));
      }, 10000);
      const finish = (error, mapsApi) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        delete window[callbackName];
        if (error) {
          googleMapsApiPromise = null;
          reject(error);
        } else {
          resolve(mapsApi);
        }
      };
      window[callbackName] = () => {
        if (settled) {
          delete window[callbackName];
          return;
        }
        const mapsApi = window.google && window.google.maps;
        if (mapsApi && mapsApi.importLibrary) {
          finish(null, mapsApi);
        } else {
          finish(new Error('Google Maps did not initialize. Check that Maps JavaScript API is enabled and allowed for this key.'));
        }
      };
      script.onerror = () => finish(new Error('Google Maps could not be loaded.'));
      script.async = true;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&callback=${callbackName}&loading=async&v=weekly`;
      document.head.append(script);
    });
  }
  return googleMapsApiPromise;
}

function loadGoogleMapsPlacesLibrary(apiKey) {
  if (!googlePlacesLibraryPromise) {
    googlePlacesLibraryPromise = loadGoogleMapsApi(apiKey)
      .then(mapsApi => withTimeout(
        mapsApi.importLibrary('places'),
        10000,
        'Loading Google Places timed out. Check that Places API (New) is enabled and allowed for this key.'
      ))
      .then(library => {
        if (!library.Place || typeof library.Place.searchByText !== 'function') {
          throw new Error('Google Places search is unavailable. Check that Places API (New) is enabled and allowed for this key.');
        }
        return library;
      })
      .catch(error => {
        googlePlacesLibraryPromise = null;
        throw error;
      });
  }
  return googlePlacesLibraryPromise;
}

async function findStreetViewLocation(query, apiKey) {
  const { Place } = await loadGoogleMapsPlacesLibrary(apiKey);
  let response;
  try {
    response = await withTimeout(
      Place.searchByText({ textQuery: query, fields: ['location'], maxResultCount: 1 }),
      10000,
      'Google Places search timed out. Check your connection and API settings.'
    );
  } catch (error) {
    const reason = error && error.message ? error.message : String(error);
    if (reason.includes('REQUEST_DENIED')) {
      throw new Error('Google denied the area search. Enable and allow Maps JavaScript API and Places API (New) for this key.');
    }
    if (reason.includes('OVER_QUERY_LIMIT')) {
      throw new Error('Google Places search has reached its quota limit.');
    }
    throw new Error(reason);
  }

  return streetViewCoordinates(response?.places?.[0]?.location, query);
}

function streetViewCoordinates(location, query) {
  const latitude = typeof location?.lat === 'function' ? location.lat() : location?.lat;
  const longitude = typeof location?.lng === 'function' ? location.lng() : location?.lng;
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
      !Number.isFinite(longitude) || Math.abs(longitude) > 180) {
    throw new Error(`Google Maps could not find coordinates for ${query}.`);
  }
  return `${latitude},${longitude}`;
}

async function findStreetViewPanorama(coordinates, apiKey) {
  const mapsApi = await loadGoogleMapsApi(apiKey);
  const { StreetViewService } = await withTimeout(
    mapsApi.importLibrary('streetView'), 10000, 'Loading Street View timed out.'
  );
  const service = new StreetViewService();
  const [lat, lng] = coordinates.split(',').map(Number);
  for (const radius of [250, 1000]) {
    const pano = await withTimeout(new Promise((resolve, reject) => {
      service.getPanorama({ location: { lat, lng }, radius, preference: 'nearest' }, (data, status) => {
        if (status === 'OK') resolve(data?.location?.pano ?? null);
        else if (status === 'ZERO_RESULTS') resolve(null);
        else reject(new Error('Google Street View could not check nearby imagery.'));
      }).catch(reject);
    }), 10000, 'Checking Street View coverage timed out.');
    if (pano) return pano;
  }
  return null;
}

const results = $('#results');
const reviews = $('#reviews');
const journey = $('#journey');

const flightOptions = [
  'Economy sale fare', 'Economy in low season', 'Standard economy',
  'Economy in peak season', 'Flexible economy', 'Premium economy'
];
const stayOptions = [
  'Hostel dorm bed', 'Budget private room', 'Standard hotel',
  'Apartment rental', 'Boutique hotel', 'Upscale hotel'
];
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 0
});

function priceExamples(amount, examples, options, basis, fallback) {
  if (!examples?.length) return `<p>${fallback}</p>`;
  return `
    <p class="price">${usd.format(amount)} USD</p>
    <p class="price-note">Sample budget. ${basis}</p>
    <details class="price-examples">
      <summary>See ${examples.length} more sample prices</summary>
      <dl>${examples.map((price, index) => `
        <div><dt>${options[index]}</dt><dd>${usd.format(price)}</dd></div>
      `).join('')}</dl>
    </details>`;
}

async function search(destination) {
  const field = $('#destination');
  const submit = $('#search button');
  field.value = destination;
  $('#search-error').textContent = '';
  submit.disabled = true;
  submit.textContent = 'Searching…';
  try {
    const response = await fetch('/api/destination', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ destination })
    });
    const place = await response.json();
    if (!response.ok) throw new Error(place.error);
    showResult(place);
  } catch (error) {
    $('#search-error').textContent = error.message || 'Search is unavailable. Try again.';
    field.focus();
  } finally {
    submit.disabled = false;
    submit.textContent = 'Find my destination';
  }
}

let displayedPlace;

function showResult(place, scroll = true) {
  displayedPlace = place;
  const currencyButton = $('#currency-button');
  currencyButton.dataset.destination = place.name;
  currencyButton.dataset.country = place.country || '';
  const fullName = [place.name, place.country].filter(Boolean).join(', ');
  const topReviews = [...recordFor(place).reviews]
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 3);
  const sampleReviews = (place.sampleReviews ?? []).slice(0, 3 - topReviews.length);
  const previewReviews = [
    ...topReviews,
    ...sampleReviews.map(review => ({ ...review, sample: true }))
  ];
  results.hidden = false;
  reviews.hidden = true;
  reviews.replaceChildren();
  journey.hidden = true;
  journey.replaceChildren();
  results.innerHTML = `
    <header class="destination-banner">
      <p class="eyebrow">${escape(place.country || 'DESTINATION')}</p>
      <h2>${escape(place.name)}</h2>
      <p>${escape(place.description || 'Compare travel options and build your itinerary.')}</p>
    </header>
    <p><button id="plot">Plot the Journey
      <svg aria-hidden="true" viewBox="0 0 88 32" fill="none">
        <path d="M2 21 C22 21 32 29 54 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-dasharray="5 6"/>
        <path d="M58 13 86 3 76 30 69 20 86 3 65 17Z" fill="currentColor"/>
        <path d="M66 19 67 26 70 22Z" fill="currentColor"/>
      </svg>
    </button></p>
    <div class="split">
      <article class="card"><h3>Flights</h3>
      ${priceExamples(place.flight, place.flightExamples, flightOptions, 'Round trip per person from New York, in USD.', 'Choose your departure airport and dates to compare fares.')}
      <a class="button" href="/flights/?to=${encodeURIComponent(fullName)}">Compare flights</a></article>
      <article class="card"><h3>Hotels & stays</h3>
      ${priceExamples(place.stay, place.stayExamples, stayOptions, 'Per night in USD, per room or dorm bed.', 'Check current rates with your dates.')}
      <a class="button" href="/stays/?destination=${encodeURIComponent(fullName)}">Compare stays</a></article>
    </div>
    <article class="card review-preview" aria-labelledby="review-preview-heading">
      <h3 id="review-preview-heading">Top-rated traveler reviews</h3>
      <p class="review-preview-note">${topReviews.length ? 'Highest-rated reviews saved in this browser.' : sampleReviews.length ? 'Preview how traveler reviews will appear here.' : 'No traveler reviews have been saved in this browser yet.'}</p>
      ${previewReviews.length ? previewReviews.map(review => `
        <blockquote class="review-preview-item">
          <strong>${review.rating}/5 stars</strong>
          ${review.sample ? '<span class="review-preview-note"> · Fictional sample</span>' : ''}
          <p>${escape(review.text)}</p>
        </blockquote>`).join('') : '<p>Been there? Share your experience to help other travelers.</p>'}
    </article>
    <p class="actions" style="margin-top:1rem"><button id="review-action" class="outline">Been here? Write a review</button></p>`;
  showDestinationPhoto(results.querySelector('.destination-banner'), place);
  $('#plot').onclick = () => {
    renderJourney(place);
    journey.scrollIntoView();
  };
  $('#review-action').onclick = () => {
    renderReviews(place);
    reviews.scrollIntoView();
  };
  if (scroll) results.scrollIntoView();
}

function renderReviews(place) {
  const record = recordFor(place);
  const photos = record.reviews.filter(review => review.photo);
  reviews.hidden = false;
  reviews.innerHTML = `
    <p class="eyebrow">${escape(place.name.toUpperCase())}</p>
    <h2>Been here? Share your experience</h2>
    <div class="scrapbook">
      ${photos.map(review => `<img src="${escape(review.photo)}" alt="${escape(review.text.slice(0, 100))}">`).join('')}
    </div>
    <div class="split">
      <article class="card stack">
        <h3>Traveler reviews</h3>
        ${record.reviews.length ? record.reviews.map(review => `<div><strong>${review.rating}/5 stars</strong><p>${escape(review.text)}</p></div>`).join('') : '<p>No reviews yet. If you have visited, be the first to share your experience.</p>'}
      </article>
      <article class="card stack">
        <h3>Write a review</h3>
        <form id="review" class="stack">
          <label>Rating<select name="rating" required><option value="">Choose 1–5 stars</option>${[5,4,3,2,1].map(rating => `<option value="${rating}">${rating} / 5</option>`).join('')}</select></label>
          <label>Your experience<textarea name="text" maxlength="1000" required></textarea></label>
          <label>Optional photo<input name="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>
          <button>Save review</button>
        </form>
      </article>
    </div>`;

  $('#review').onsubmit = async event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const text = fields.get('text').trim();
    const rating = Number(fields.get('rating'));
    const file = fields.get('photo');
    if (!text || rating < 1 || rating > 5) return;
    if (file.size > 750000 || (file.size && !['image/jpeg','image/png','image/webp'].includes(file.type))) {
      return alert('Choose a JPEG, PNG, or WebP photo under 750 KB.');
    }
    let photo = '';
    try {
      photo = file.size ? await readPhoto(file) : '';
    } catch {
      return alert('The photo could not be read.');
    }

    const currentRecord = recordFor(place);
    try {
      save(place, { ...currentRecord, reviews: [...currentRecord.reviews, { text, rating, photo }] });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'QuotaExceededError') {
        return alert('Your device is out of storage. Try saving a smaller photo.');
      }
      throw error;
    }
    renderReviews(place);
    $('#review select').focus({ preventScroll: true });
  };
}

function setupStreetView(place) {
  const context = streetViewContext(place);
  const panel = $('#street-view');
  panel.innerHTML = `
    <form class="street-view-search">
      <label>Search an area in ${escape(context)}
        <input type="search" maxlength="80" placeholder="Neighborhood or landmark" autocomplete="off">
      </label>
      <button type="submit">Search</button>
    </form>
    <div class="street-view-result"></div>`;
  const form = panel.querySelector('form');
  const input = form.querySelector('input');
  const submit = form.querySelector('button');
  const result = panel.querySelector('.street-view-result');
  let streetViewRequest = 0;

  async function showStreetView(target = {}) {
    const { area = '', placeId = '', stopQuery = '' } = target;
    const request = ++streetViewRequest;
    const isCurrent = () => request === streetViewRequest && result.isConnected;
    let query = stopQuery || (area ? `${area}, ${context}` : context);
    const mapsLink = external(placeId ? googlePlaceMap(placeId, query) : maps(query), 'Open in Google Maps');
    if (!area) input.value = '';
    submit.disabled = true;
    result.innerHTML = `<p role="status">Looking for Street View…</p>${mapsLink}`;

    try {
      let location = area || placeId || stopQuery ? null : randomStreetViewLocation(place);
      const apiKey = await getGoogleMapsEmbedApiKey();
      if (!isCurrent()) return;
      if (!apiKey) {
        const fallback = location
          ? external(`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${encodeURIComponent(location)}`, 'Open Street View in Google Maps')
          : mapsLink;
        result.innerHTML = `<p role="status">Embedded Street View is unavailable. Explore this location in Google Maps.</p>${fallback}`;
        return;
      }

      if (placeId) {
        const { Place } = await loadGoogleMapsPlacesLibrary(apiKey);
        const stop = new Place({ id: placeId });
        await withTimeout(stop.fetchFields({ fields: ['location', 'displayName'] }), 8000, 'Stop location lookup timed out.');
        query = stop.displayName || query;
        location = streetViewCoordinates(stop.location, query);
      } else if (!location) {
        location = await findStreetViewLocation(query, apiKey);
      }
      if (!isCurrent()) return;
      const pano = await findStreetViewPanorama(location, apiKey);
      if (!isCurrent()) return;
      if (!pano) {
        result.innerHTML = `<p role="status">Google found no Street View imagery near ${escape(query)}. Try a nearby street or landmark.</p>${mapsLink}`;
        return;
      }

      const streetViewUrl = new URL('https://www.google.com/maps/embed/v1/streetview');
      streetViewUrl.searchParams.set('key', apiKey);
      streetViewUrl.searchParams.set('pano', pano);
      streetViewUrl.searchParams.set('location', location);
      streetViewUrl.searchParams.set('radius', '1000');
      streetViewUrl.searchParams.set('heading', String(Math.floor(Math.random() * 360)));
      result.innerHTML = `
        <iframe title="Google Street View near ${escape(query)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" src="${escape(streetViewUrl.href)}"></iframe>
        <p>Street View near ${escape(query)}.</p>
        <button class="outline" type="button">Show another view</button>
        ${mapsLink}`;
      result.querySelector('button').addEventListener('click', () => {
        showStreetView(target);
      }, { once: true });
    } catch (error) {
      if (isCurrent()) result.innerHTML = `<p role="status">${escape(error.message || 'Street View could not be loaded.')}</p>${mapsLink}`;
    } finally {
      if (isCurrent()) submit.disabled = false;
    }
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (submit.disabled) return;
    const area = input.value.trim();
    if (area.length <= 80) showStreetView({ area });
  });

  return showStreetView;
}

const activitySearchTerms = {
  All: 'things to do',
  Attractions: 'tourist attractions and museums',
  Parks: 'parks and gardens',
  Beaches: 'beaches',
  Activities: 'outdoor activities and tours',
  Food: 'restaurants and local food'
};

async function searchGoogleActivities(query) {
  const apiKey = await getGoogleMapsEmbedApiKey();
  if (!apiKey) throw new Error('Google Places is unavailable.');
  const { Place } = await loadGoogleMapsPlacesLibrary(apiKey);
  const { places } = await withTimeout(Place.searchByText({
    textQuery: query,
    fields: ['id', 'displayName', 'formattedAddress', 'websiteURI', 'internationalPhoneNumber', 'nationalPhoneNumber'],
    maxResultCount: 8
  }), 10000, 'Google Places search timed out.');
  return places.filter(place => place.displayName);
}

function activityPhone(name, place) {
  for (const phone of [place.internationalPhoneNumber, place.nationalPhoneNumber]) {
    if (!phone) continue;
    const number = phone.replace(/[\s().-]/g, '');
    if (!/^\+?\d{3,15}$/.test(number)) continue;
    return `<a class="activity-phone" href="tel:${number}" aria-label="Call ${escape(name)} at ${escape(phone)}">Call ${escape(phone)}</a>`;
  }
  return '';
}

function activityWebsite(name, website) {
  if (!website) return '';
  let url;
  try {
    url = new URL(website);
  } catch {
    return '';
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
  return `<a class="activity-website" href="${escape(url.href)}" target="_blank" rel="noopener noreferrer"
    aria-label="Website for ${escape(name)} (opens in a new tab)">Website ↗</a>`;
}

function googlePlaceCredits(attributions = []) {
  return attributions.filter(({ provider }) => provider)
    .map(({ provider, providerURI }) => /^https?:\/\//i.test(providerURI)
      ? `<a href="${escape(providerURI)}" target="_blank" rel="noopener">${escape(provider)}</a>`
      : escape(provider)).join(', ');
}

async function labelItineraryPlaces(container) {
  const links = container.querySelectorAll('[data-google-place]');
  if (!links.length) return;
  try {
    const apiKey = await getGoogleMapsEmbedApiKey();
    if (!apiKey || !container.isConnected) return;
    const { Place } = await loadGoogleMapsPlacesLibrary(apiKey);
    for (const link of links) {
      if (!link.isConnected) return;
      const place = new Place({ id: link.dataset.googlePlace });
      try {
        await withTimeout(place.fetchFields({ fields: ['displayName', 'formattedAddress'] }), 5000, 'Place lookup timed out.');
        if (place.displayName) {
          link.textContent = place.displayName;
          link.href = googlePlaceMap(link.dataset.googlePlace, place.displayName);
        }
        if (place.formattedAddress) {
          link.parentElement.querySelector('[data-place-address]').textContent = place.formattedAddress;
        }
        const directionsDestination = [place.displayName, place.formattedAddress].filter(Boolean).join(', ');
        if (directionsDestination) {
          const box = link.closest('.itinerary-stop-box');
          const zoom = box.querySelector('[data-map-stop]');
          if (zoom) zoom.dataset.mapQuery = directionsDestination;
          box.querySelector('.stop-directions a').href = googleDirections(directionsDestination, link.dataset.googlePlace);
        }
        const credits = googlePlaceCredits(place.attributions ?? []);
        if (credits) {
          const creditLine = link.parentElement.querySelector('[data-place-credits]');
          creditLine.innerHTML = ` · ${credits}`;
          creditLine.hidden = false;
        }
      } catch {
        // Keep the Google Maps link available if the place details cannot load.
      }
    }
  } catch {
    // Saved places can still be opened on Google Maps.
  }
}

async function getStopPhotos({ photoPlace, photoName, photoDestination }) {
  const apiKey = await getGoogleMapsEmbedApiKey();
  if (!apiKey) throw new Error('Google Maps photos are unavailable.');
  const { Place } = await loadGoogleMapsPlacesLibrary(apiKey);
  if (photoPlace) {
    const place = new Place({ id: photoPlace });
    await withTimeout(place.fetchFields({ fields: ['displayName', 'photos'] }), 8000, 'Photo lookup timed out.');
    return place;
  }

  const { places } = await withTimeout(Place.searchByText({
    textQuery: `${photoName}, ${photoDestination}`,
    fields: ['displayName', 'photos'],
    maxResultCount: 5
  }), 8000, 'Photo lookup timed out.');
  return places.find(place => place.displayName?.trim().toLowerCase() === photoName.trim().toLowerCase());
}

function renderStopPhotos(content, place) {
  const photos = place?.photos ?? [];
  if (!photos.length) {
    content.innerHTML = '<p role="status">No photos are available for this stop.</p>';
    return;
  }

  content.innerHTML = `
    <figure class="stop-photo-frame"></figure>
    <div class="actions stop-photo-controls">
      <button class="outline" type="button" data-photo-step="-1">Previous</button>
      <span role="status"></span>
      <button class="outline" type="button" data-photo-step="1">Next</button>
    </div>`;
  const frame = content.querySelector('figure');
  const count = content.querySelector('[role="status"]');
  let index = 0;

  function showPhoto() {
    const photo = photos[index];
    const alt = `${place.displayName || 'Saved stop'}, photo ${index + 1}`;
    const authors = (photo.authorAttributions ?? []).map(({ displayName, uri }) =>
      /^https:\/\//i.test(uri)
        ? `<a href="${escape(uri)}" target="_blank" rel="noopener">${escape(displayName)}</a>`
        : escape(displayName)).join(', ');
    let uri;
    try {
      uri = photo.getURI({ maxWidth: 800, maxHeight: 600 });
    } catch {
      // The other photos remain available when one image URL cannot be generated.
    }
    frame.innerHTML = `
      ${/^https:\/\//i.test(uri) ? `<img src="${escape(uri)}" alt="${escape(alt)}">` : '<p>Photo unavailable.</p>'}
      <figcaption><span translate="no">Google Maps</span>${authors ? ` · ${authors}` : ''}</figcaption>`;
    frame.querySelector('img')?.addEventListener('error', event => {
      const message = document.createElement('p');
      message.textContent = 'This photo could not be loaded.';
      event.currentTarget.replaceWith(message);
    }, { once: true });
    count.textContent = `${index + 1} of ${photos.length}`;
  }

  for (const button of content.querySelectorAll('[data-photo-step]')) {
    button.hidden = photos.length === 1;
    button.onclick = () => {
      index = (index + Number(button.dataset.photoStep) + photos.length) % photos.length;
      showPhoto();
    };
  }
  showPhoto();
}

let stopPhotoPanelId = 0;

function setupStopPhotos(container) {
  for (const gallery of container.querySelectorAll('[data-photo-place]')) {
    const button = gallery.querySelector('button');
    const content = gallery.querySelector('.stop-photo-content');
    content.id = `stop-photo-panel-${++stopPhotoPanelId}`;
    button.setAttribute('aria-controls', content.id);
    let request = 0;
    button.onclick = async () => {
      const version = ++request;
      const open = content.hidden;
      content.hidden = !open;
      button.setAttribute('aria-expanded', String(open));
      button.textContent = open ? 'Hide photos' : 'Browse photos';
      content.replaceChildren();
      if (!open) return;
      content.innerHTML = '<p role="status">Loading photos…</p>';
      try {
        const place = await getStopPhotos(gallery.dataset);
        if (gallery.isConnected && version === request) renderStopPhotos(content, place);
      } catch {
        if (gallery.isConnected && version === request) {
          content.innerHTML = '<p role="status">Photos could not be loaded. You can still browse this stop in Google Maps.</p>';
        }
      }
    };
  }
}

function weatherDescription(code) {
  if (code === 0) return 'Clear';
  if (code === 1 || code === 2) return 'Partly cloudy';
  if (code === 3) return 'Overcast';
  if (code === 45 || code === 48) return 'Fog';
  if ([51, 53, 55, 56, 57].includes(code)) return 'Drizzle';
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'Rain';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'Snow';
  if ([95, 96, 99].includes(code)) return 'Thunderstorms';
  return 'Conditions unavailable';
}

let journeyWeatherUnit = 'F';

function setupJourneyWeather(place) {
  const content = $('#journey-weather-content');
  const unit = $('#journey-weather-unit');
  let forecast;

  const temperature = value => Number.isFinite(value)
    ? `${Math.round(unit.value === 'F' ? value * 9 / 5 + 32 : value)}°${unit.value}`
    : '—';
  const dayFormat = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' });

  function renderForecast(weather) {
    content.innerHTML = `
      <p>${escape(weather.location)}</p>
      <p class="weather-now"><strong>${temperature(weather.current.temperature)}</strong> ${weatherDescription(weather.current.code)}</p>
      <ul class="weather-forecast" aria-label="Three-day forecast">${weather.forecast.map(({ date, code, high, low }) => `
        <li><time datetime="${escape(date)}">${dayFormat.format(new Date(date))}</time>
          <span>${weatherDescription(code)}</span><span>${temperature(low)} to ${temperature(high)}</span></li>
      `).join('')}</ul>
      <a class="weather-source" href="https://open-meteo.com/" target="_blank" rel="noopener">Weather data by Open-Meteo</a>`;
  }

  unit.value = journeyWeatherUnit;
  unit.onchange = () => {
    journeyWeatherUnit = unit.value;
    if (forecast) renderForecast(forecast);
  };

  async function updateWeather() {
    content.innerHTML = '<p role="status">Loading weather…</p>';
    const params = new URLSearchParams({ destination: place.name, country: place.country || '' });
    try {
      const response = await fetch(`/api/weather?${params}`);
      const weather = await response.json();
      if (!response.ok) throw new Error(weather.error);
      if (!content.isConnected) return;
      forecast = weather;
      renderForecast(forecast);
    } catch (error) {
      if (!content.isConnected) return;
      content.innerHTML = `<p role="status">${escape(error.message || 'Weather could not be loaded.')}</p><button class="outline" type="button">Try again</button>`;
      content.querySelector('button').onclick = updateWeather;
    }
  }

  return updateWeather();
}

function journeyMapUrl(query, zoom) {
  const url = new URL('https://maps.google.com/maps');
  url.search = new URLSearchParams({ q: query, output: 'embed' });
  if (zoom) url.searchParams.set('z', zoom);
  return url.href;
}

function setupJourneyMap(destination, initialTarget, showStreetView) {
  const frame = $('#journey-map-frame');
  const reset = $('#itinerary-map-reset');
  const status = $('#itinerary-map-status');
  let selectedTarget = null;
  let selection = 0;

  function syncButtons() {
    journey.querySelectorAll('[data-map-stop]').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.mapStop === selectedTarget?.plan));
    });
  }

  async function showStop(target, scroll = true) {
    const version = ++selection;
    const { plan, query } = target;
    const id = googlePlaceStop.exec(plan)?.[1];
    let url;
    const stopQuery = query || `${id ? 'Saved place' : plan}, ${destination}`;
    status.textContent = '';

    if (id) {
      try {
        const apiKey = await getGoogleMapsEmbedApiKey();
        if (apiKey) {
          const embed = new URL('https://www.google.com/maps/embed/v1/place');
          embed.search = new URLSearchParams({ key: apiKey, q: `place_id:${id}`, zoom: '17' });
          url = embed.href;
        }
      } catch {
        // Try the place's display name and address if the API key cannot be loaded.
      }
      if (!url && query) url = journeyMapUrl(query, '17');
    } else {
      url = journeyMapUrl(stopQuery, '17');
    }

    if (version !== selection || !frame.isConnected) return;
    showStreetView({ placeId: id, stopQuery });
    if (!url) {
      status.textContent = 'This stop could not be opened in the embedded map. Use its Google Maps link.';
      if (scroll) status.scrollIntoView({ block: 'nearest' });
      return;
    }
    selectedTarget = target;
    frame.src = url;
    reset.hidden = false;
    syncButtons();
    if (scroll) frame.scrollIntoView({ block: 'nearest' });
  }

  reset.onclick = () => {
    selection++;
    selectedTarget = null;
    frame.src = journeyMapUrl(destination);
    showStreetView();
    status.textContent = '';
    reset.hidden = true;
    syncButtons();
    frame.focus({ preventScroll: true });
  };
  journey.onclick = event => {
    const button = event.target.closest('[data-map-stop]');
    if (button) showStop({ plan: button.dataset.mapStop, query: button.dataset.mapQuery });
  };
  if (initialTarget) showStop(initialTarget, false);
  else showStreetView();
  return { selectedTarget: () => selectedTarget, syncButtons };
}

let journeyAdvisoryTimer;
async function showJourneyAdvisory(place) {
  clearTimeout(journeyAdvisoryTimer);
  const panel = $('#journey-advisory');
  const params = new URLSearchParams({ destination: place.name, country: place.country || '' });
  try {
    const response = await fetch(`/api/advisories/destination?${params}`);
    const advisory = await response.json();
    if (!response.ok) throw new Error(advisory.error);
    if (!panel.isConnected) return;
    const updated = advisory.updated.slice(0, 10);
    const dateLabel = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(updated));
    panel.innerHTML = `
      <p><strong>${escape(advisory.name)} · ${escape(advisory.advice)}</strong></p>
      <p>Global Affairs Canada · Updated <time datetime="${escape(updated)}">${escape(dateLabel)}</time><br>Last checked ${escape(new Date(advisory.checkedAt).toLocaleString())}</p>
      ${advisory.summary ? `<p>${escape(advisory.summary)}</p>` : ''}
      ${external(advisory.url, 'Read the full advisory')}`;
  } catch (error) {
    if (!panel.isConnected) return;
    panel.innerHTML = `<p role="status">${escape(error.message || 'Travel advisory could not be loaded.')}</p>
      ${external('https://travel.gc.ca/travelling/advisories', 'Browse official travel advisories')}`;
  } finally {
    if (panel.isConnected) {
      journeyAdvisoryTimer = setTimeout(() => {
        if (panel.isConnected) showJourneyAdvisory(place);
      }, 5 * 60 * 1000);
    }
  }
}

function renderJourney(place, { category = 'All', activityQuery = '', mapTarget = null } = {}) {
  const fullName = [place.name, place.country].filter(Boolean).join(', ');
  const record = recordFor(place);
  const journeySaved = records.has(keyFor(place));
  const curatedStops = new Set(place.activities.map(([, name]) => name));
  journey.hidden = false;
  journey.innerHTML = `
    <p class="eyebrow">${escape(place.name.toUpperCase())}</p>
    <div class="actions journey-heading">
      <h2>Plot the Journey</h2>
      <button id="save-journey" type="button" ${journeySaved ? 'disabled' : ''}>${journeySaved ? 'Journey saved' : 'Save my journey'}</button>
    </div>
    <p id="save-journey-status" role="status"></p>
    <div class="split journey-layout">
      <div class="stack journey-details">
        <article class="card journey-map"><h3>Get your bearings</h3>
          <iframe id="journey-map-frame" title="Google Maps view of ${escape(place.name)}" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" src="${escape(journeyMapUrl(fullName))}"></iframe>
          <div class="trip-actions">
            ${external(maps(fullName), 'Open in Google Maps')}
            <button class="outline" id="itinerary-map-reset" type="button" hidden>Show destination overview</button>
          </div>
          <p id="itinerary-map-status" role="status"></p>
        </article>
        <article class="card stack"><h3>Google Street View</h3>
          <div id="street-view"><p role="status">Loading Street View…</p></div>
        </article>
        <article id="journey-weather" class="card">
          <div class="actions weather-heading">
            <h3>Current weather</h3>
            <label class="sr" for="journey-weather-unit">Temperature unit</label>
            <select id="journey-weather-unit">
              <option value="F">Fahrenheit (°F)</option>
              <option value="C">Celsius (°C)</option>
            </select>
          </div>
          <div id="journey-weather-content"></div>
        </article>
        <article class="card">
          <h3>Destination travel advisory</h3>
          <div id="journey-advisory"><p role="status">Loading travel advisory…</p></div>
        </article>
      </div>
      <div class="stack journey-tools">
        <article class="card" id="things-to-do"><h3>Things to do</h3>
          <label for="category">Category</label>
          <select id="category">${Object.keys(activitySearchTerms).map(category => `<option>${category}</option>`).join('')}</select>
          <form id="activity-search" class="activity-search" role="search" aria-label="Search things to do">
            <label for="activity-query">Search in ${escape(place.name)}</label>
            <input id="activity-query" type="search" maxlength="100" placeholder="e.g. museums, cafés, or walking tours">
            <button type="submit">Search</button>
            <button id="clear-activity-search" class="outline" type="button" hidden>Clear search</button>
          </form>
          <div id="activities" class="stack"></div>
          <div id="google-activities"></div>
          <div id="activity-search-links" class="actions"></div>
        </article>
        <div class="stack journey-plan">
        <article id="my-itinerary" class="card stack"><h3>My itinerary</h3>
          <section class="itinerary-panel stack" aria-labelledby="itinerary-stops-heading">
            <h4 id="itinerary-stops-heading">Saved stops</h4>
            ${record.plans.length ? `<ol class="itinerary-stops">${record.plans.map((plan, index) => `<li>
              <div class="itinerary-stop-box">${itineraryStop(plan, fullName, { curated: curatedStops.has(plan), canZoom: true })}
                <div class="trip-actions">
                  ${itineraryDirections(plan, fullName)}
                  <button type="button" class="outline remove" data-index="${index}" aria-label="Remove ${googlePlaceStop.test(plan) ? 'saved place' : escape(plan)}">Remove</button>
                </div>
              </div></li>`).join('')}</ol>` : '<p>Add an activity or create a stop of your own.</p>'}
          </section>
          <form id="stop" class="itinerary-panel stack"><label>Custom stop<input name="stop" maxlength="100" required></label><button>Add to itinerary</button></form>
          <div class="itinerary-panel stack">
            <p>Saved privately on this device. Share a copy when you choose.</p>
            ${record.plans.length ? '<label class="share-option"><span><input type="checkbox" id="share-notes"> Include written reviews</span></label><button class="outline" id="share">Share itinerary link</button>' : ''}
            <p id="share-status" role="status" hidden></p>
          </div>
        </article>
        </div>
      </div>
    </div>`;
  setupJourneyWeather(place);
  showJourneyAdvisory(place);
  const showStreetView = setupStreetView(place);
  const itinerary = $('#my-itinerary');
  const journeyMap = setupJourneyMap(fullName, mapTarget, showStreetView);
  labelItineraryPlaces(itinerary);
  setupStopPhotos(itinerary);

  const saveJourney = $('#save-journey');
  const saveStatus = $('#save-journey-status');
  saveJourney.onclick = () => {
    try {
      save(place, recordFor(place));
      saveJourney.disabled = true;
      saveJourney.textContent = 'Journey saved';
      saveStatus.textContent = 'Saved to My Trips on this device.';
    } catch {
      saveStatus.textContent = 'Could not save this journey on this device. Please try again.';
    }
  };

  const categoryField = $('#category');
  categoryField.value = category;
  const activityInput = $('#activity-query');
  activityInput.value = activityQuery;
  const clearActivitySearch = $('#clear-activity-search');
  const curatedActivities = $('#activities');
  const googleActivities = $('#google-activities');
  const activitySearchLinks = $('#activity-search-links');
  let activityRequest = 0;
  const commit = (patch, source) => {
    try {
      save(place, { ...recordFor(place), ...patch });
      const target = journeyMap.selectedTarget();
      const removedTarget = target && patch.plans && record.plans.includes(target.plan) && !patch.plans.includes(target.plan);
      renderJourney(place, {
        category: categoryField.value, activityQuery,
        mapTarget: removedTarget ? null : target
      });
      (journey.querySelector(source) || journey.querySelector('h2')).focus({ preventScroll: true });
    } catch {
      alert('Your device is out of storage. Try saving a smaller photo.');
    }
  };
  const appendPlan = plan => {
    if (plan && !record.plans.includes(plan)) commit({ plans: [...record.plans, plan] }, '#stop input');
  };
  const updateActivities = async () => {
    const request = ++activityRequest;
    const category = categoryField.value;
    const query = `${activityQuery || activitySearchTerms[category]} in ${fullName}`;
    const keyword = activityQuery.toLocaleLowerCase();
    clearActivitySearch.hidden = !activityQuery;
    const list = place.activities.filter(([type, name]) => keyword
      ? `${name} ${type}`.toLocaleLowerCase().includes(keyword)
      : category === 'All' || type === category);
    curatedActivities.innerHTML = list.map(([type, name, website], index) => `
      <div class="activity-row">
        <div class="activity-row-details"><strong>${escape(name)}</strong><span>${escape(type)}</span>${activityWebsite(name, website)}</div>
        <div class="activity-row-actions">${mapZoomButton(name)}
          <button type="button" class="outline" data-add="${index}" ${record.plans.includes(name) ? 'disabled' : ''}>${record.plans.includes(name) ? 'Saved' : 'Add stop'}</button>
        </div>
      </div>`).join('');
    curatedActivities.querySelectorAll('[data-add]').forEach(button => {
      button.onclick = () => appendPlan(list[Number(button.dataset.add)][1]);
    });
    activitySearchLinks.innerHTML = external(googleSearchUrl(query), 'Search Google') +
      external(maps(query), 'Search Google Maps');
    googleActivities.innerHTML = '<p role="status">Looking up places…</p>';
    journeyMap.syncButtons();

    try {
      const places = await searchGoogleActivities(query);
      if (request !== activityRequest || !googleActivities.isConnected) return;
      if (!places.length) {
        googleActivities.innerHTML = '<p role="status">No places found. Try another search or category, or use the links below.</p>';
        return;
      }
      list.forEach(([, name, website], index) => {
        const matches = places.filter(place => place.displayName.toLowerCase() === name.toLowerCase());
        if (matches.length === 1) {
          const link = website ? '' : activityWebsite(name, matches[0].websiteURI);
          curatedActivities.children[index].querySelector('.activity-row-details')
            .insertAdjacentHTML('beforeend', link + activityPhone(name, matches[0]));
        }
      });
      googleActivities.innerHTML = `<div class="google-activity-results">
        <p class="google-activity-attribution" translate="no">Google Maps</p>
        <ul>${places.map(place => {
          const { id, displayName, formattedAddress, websiteURI, attributions } = place;
          const mapQuery = `${displayName}, ${formattedAddress || fullName}`;
          const url = id ? googlePlaceMap(id, mapQuery) : maps(mapQuery);
          const plan = `google-place:${id}`;
          const saved = record.plans.includes(plan);
          const credits = googlePlaceCredits(attributions ?? []);
          return `<li class="activity-row">
            <div class="activity-row-details">
              <a href="${escape(url)}" target="_blank" rel="noopener">${escape(displayName)}</a>
              ${formattedAddress ? `<span>${escape(formattedAddress)}</span>` : ''}
              ${activityWebsite(displayName, websiteURI)}
              ${activityPhone(displayName, place)}
              ${credits ? `<small>${credits}</small>` : ''}
            </div>
            <div class="activity-row-actions">
              ${mapZoomButton(id && googlePlaceStop.test(plan) ? plan : displayName, mapQuery)}
              ${id && googlePlaceStop.test(plan) ? `<button type="button" class="outline" data-place-stop="${escape(plan)}" aria-label="${saved ? 'Saved' : 'Add'} ${escape(displayName)} ${saved ? 'in' : 'to'} itinerary" ${saved ? 'disabled' : ''}>${saved ? 'Saved' : 'Add stop'}</button>` : ''}
            </div>
          </li>`;
        }).join('')}</ul>
      </div>`;
      journeyMap.syncButtons();
      googleActivities.querySelectorAll('[data-place-stop]').forEach(button => {
        button.onclick = () => appendPlan(button.dataset.placeStop);
      });
    } catch {
      if (request !== activityRequest || !googleActivities.isConnected) return;
      googleActivities.innerHTML = '<p role="status">Activity suggestions are temporarily unavailable. Use the search links below to explore this destination.</p>';
    }
  };
  $('#activity-search').onsubmit = event => {
    event.preventDefault();
    activityQuery = activityInput.value.trim();
    categoryField.value = 'All';
    updateActivities();
  };
  categoryField.onchange = () => {
    activityQuery = '';
    activityInput.value = '';
    updateActivities();
  };
  clearActivitySearch.onclick = () => {
    activityInput.focus();
    categoryField.onchange();
  };
  updateActivities();
  journey.querySelectorAll('.remove').forEach(button => {
    button.onclick = () => commit({ plans: record.plans.filter((_, index) => index !== Number(button.dataset.index)) }, '#stop input');
  });
  $('#stop').onsubmit = event => {
    event.preventDefault();
    appendPlan(event.currentTarget.elements.stop.value.trim());
  };
  if ($('#share')) $('#share').onclick = async () => {
    const link = new URL('/', location.origin);
    const trip = { name: place.name, plans: record.plans };
    if ($('#share-notes').checked) {
      trip.reviews = record.reviews.map(({ text, rating }) => ({ text, rating }));
    }
    link.hash = new URLSearchParams({ trip: JSON.stringify(trip) });
    const status = $('#share-status');
    status.hidden = false;
    try {
      await navigator.clipboard.writeText(link.href);
      status.textContent = 'Itinerary link copied.';
    } catch {
      status.textContent = link.href;
      status.style.overflowWrap = 'anywhere';
    }
  };
}

function readPhoto(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

$('#search').onsubmit = event => {
  event.preventDefault();
  search($('#destination').value);
};
document.querySelectorAll('[data-place]').forEach(button => {
  button.onclick = () => search(button.dataset.place);
});
const savedTrips = $('#saved');
const clearTrips = $('#clear-trips');
const tripStatus = $('#trip-status');

function renderSavedTrips() {
  savedTrips.innerHTML = records.size ? [...records].map(([key, trip]) => `
    <article class="card">
      <h3>${escape(trip.name)}</h3>
      <p>${trip.plans.length} stops · ${trip.reviews.length} reviews</p>
      <div class="trip-actions">
        <button class="outline" type="button" data-open="${escape(trip.name)}">Open trip</button>
        <button class="outline delete-trip" type="button" data-remove-trip="${escape(key)}" aria-label="Remove trip to ${escape(trip.name)}">Remove trip</button>
      </div>
    </article>`).join('') : '<p>Your saved trips will appear here.</p>';
  clearTrips.hidden = !records.size;
  savedTrips.querySelectorAll('[data-open]').forEach(button => {
    button.onclick = async () => {
      $('#profile').close();
      await search(button.dataset.open);
      $('#plot')?.click();
    };
  });
  savedTrips.querySelectorAll('[data-remove-trip]').forEach(button => {
    button.onclick = () => {
      const key = button.dataset.removeTrip;
      const trip = records.get(key);
      if (!trip || !confirm(`Remove ${trip.name} from My Trips? This deletes its itinerary, reviews, photos, and finds from this browser.`)) return;
      const next = new Map(records);
      next.delete(key);
      deleteTrips(next, `${trip.name} was removed.`);
    };
  });
}

function deleteTrips(next, message) {
  const activeKey = displayedPlace && keyFor(displayedPlace);
  const removedActiveTrip = records.has(activeKey) && !next.has(activeKey);
  try {
    saveTripRecords(next);
  } catch {
    tripStatus.textContent = 'Could not delete the saved trips. Please try again.';
    tripStatus.hidden = false;
    return;
  }

  if (removedActiveTrip) {
    const place = displayedPlace;
    const showingJourney = !journey.hidden;
    const showingReviews = !reviews.hidden;
    showResult(place, false);
    if (showingJourney) renderJourney(place);
    if (showingReviews) renderReviews(place);
  }
  renderSavedTrips();
  tripStatus.textContent = message;
  tripStatus.hidden = false;
  tripStatus.focus();
}

clearTrips.onclick = () => {
  if (!records.size || !confirm('Delete all trip history? This deletes every saved itinerary, review, photo, and find from this browser.')) return;
  deleteTrips(new Map(), 'Trip history was deleted.');
};

$('#profile-button').onclick = () => {
  tripStatus.hidden = true;
  renderSavedTrips();
  $('#profile').showModal();
};

const shared = new URLSearchParams(location.hash.slice(1)).get('trip');
if (shared) {
  try {
    const trip = JSON.parse(shared);
    if (typeof trip.name === 'string' && Array.isArray(trip.plans) && trip.plans.every(plan => typeof plan === 'string')) {
      const section = document.createElement('section');
      section.className = 'section';
      const reviews = Array.isArray(trip.reviews) ? trip.reviews.filter(review =>
        typeof review?.text === 'string' && Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5
      ) : [];
      const treasures = Array.isArray(trip.treasures) ? trip.treasures.filter(note => typeof note === 'string') : [];
      section.innerHTML = `<article class="card"><p class="eyebrow">SHARED ITINERARY</p><h2>${escape(trip.name)}</h2><ol class="itinerary-stops">${trip.plans.map(plan => `<li><div class="itinerary-stop-box">${itineraryStop(plan, trip.name)}</div></li>`).join('')}</ol>${reviews.length ? '<h3>Travel reviews</h3>' : ''}${reviews.map(review => `<p><strong>${review.rating}/5</strong> ${escape(review.text)}</p>`).join('')}${treasures.length ? '<h3>Treasure finds</h3>' : ''}${treasures.map(note => `<p>${escape(note)}</p>`).join('')}</article>`;
      results.before(section);
      labelItineraryPlaces(section);
      setupStopPhotos(section);
      section.scrollIntoView();
    }
  } catch {
    $('#search-error').textContent = 'This itinerary link could not be read.';
  }
}
