const el = id => document.getElementById(id);
const message = text => { el('message').textContent = text; };
const storageKey = 'realtravel.nearby';
const ready = navigator.serviceWorker?.register('/map/sw.js')
  .then(() => navigator.serviceWorker.ready).catch(() => false);
let saved, map, markers, busy = false;
const textNode = text => document.createTextNode(text);
let watchId, current, dot, origin, accuracy;

function updatePosition() {
  const inside = Boolean(current && saved && map.distance(saved.center, current) <= 1000);
  el('save-here').hidden = !current || !navigator.onLine || inside;
  el('save-here').textContent = saved ? 'Replace saved map with my area' : 'Save my area';
  if (current) {
    el('position').textContent = inside
      ? 'Blue dot · Your location (accuracy about ' + accuracy + ' m). Distances use your location within the saved area.'
      : (saved ? 'You’re outside the saved area. ' : 'No saved map. ') +
        (navigator.onLine ? 'Save your area to see nearby places.' : 'Connect to download nearby places.');
  }
  if (!map) return;
  const next = inside ? current : saved.center;
  dot.setLatLng(next).setStyle({ fillColor: inside ? '#145de0' : '#52665e' });
  el('stamp').textContent = 'Saved ' + new Date(saved.time).toLocaleString() +
    (inside ? '' : ' · Distances from the saved center (gray dot)');
  // Avoid rebuilding thousands of markers for small GPS fluctuations.
  const changedSource = (origin === saved.center) !== (next === saved.center);
  if (!origin || changedSource || map.distance(origin, next) >= 10) {
    origin = next;
    showPlaces();
  }
  dot.bringToFront();
}

function showPlaces() {
  markers.clearLayers();
  const group = el('group').value;
  const query = el('filter').value.trim().toLowerCase();
  const results = document.createDocumentFragment();
  const places = saved.places.filter(p => (group === 'All places' || p.group === group) &&
    [p.name, p.type, p.address].join(' ').toLowerCase().includes(query))
    .map(p => ({ ...p, distance: Math.round(map.distance(origin, p.position)) }))
    .filter(p => p.distance <= 1000).sort((a, b) => a.distance - b.distance);
  el('count').textContent = places.length + ' places · nearest first';
  for (const p of places) {
    const button = document.createElement('button');
    const details = document.createElement('small');
    details.textContent = [p.distance + ' m', p.name && p.type, p.address].filter(Boolean).join(' · ');
    const content = document.createElement('span');
    content.append(textNode(p.name || p.type), details);
    button.append(content);
    const marker = L.circleMarker(p.position, {
      color: 'white', weight: 1, radius: 6, fillOpacity: 1,
      fillColor: p.group === 'Hostels' ? '#853795' : p.group === 'Food & drink' ? '#bb4d21' : '#195645'
    }).addTo(markers).bindPopup(content.cloneNode(true));
    button.onclick = () => {
      el('map').scrollIntoView({ block: 'nearest' });
      map.setView(p.position, 18, { animate: false });
      marker.openPopup();
    };
    results.append(button);
  }
  el('results').replaceChildren(results);
  dot.bringToFront();
}

function draw() {
  el('area').hidden = false;
  el('label').textContent = saved.label;
  if (map) map.remove();
  const bounds = L.latLng(saved.center).toBounds(2100);
  map = L.map('map', { preferCanvas: true, maxBounds: bounds.pad(0.6), minZoom: 13, maxZoom: 20 });
  map.fitBounds(bounds);
  for (const road of saved.roads) {
    const major = /^(primary|secondary|tertiary|trunk|motorway)$/.test(road.type);
    const line = L.polyline(road.points, {
      color: road.type === 'water' ? '#83bfce' : major ? '#e9bd70' : '#fff',
      weight: major ? 5 : 3, opacity: 1
    }).addTo(map);
    if (road.name) line.bindTooltip(textNode(road.name), { sticky: true });
  }
  dot = L.circleMarker(saved.center, { color: 'white', fillOpacity: 1, radius: 9, interactive: false }).addTo(map);
  markers = L.layerGroup().addTo(map);
  origin = null;
  updatePosition();
}

async function download(params, label) {
  if (busy) return;
  busy = true;
  el('save-here').disabled = true;
  message('Downloading streets and places…');
  try {
    const response = await fetch('/api/map?' + new URLSearchParams(params), { signal: AbortSignal.timeout(30000) });
    const data = await response.json();
    if (!response.ok) return message(data.error);
    const next = { ...data, label: data.label || label, time: Date.now() };
    localStorage.setItem(storageKey, JSON.stringify(next));
    saved = next;
    el('filter').value = '';
    el('group').selectedIndex = 0;
    draw();
    message(await ready ? 'Ready offline.' : 'Map stored, but offline page access is unavailable.');
  } catch (error) {
    message(error.name === 'QuotaExceededError' ? 'Not enough browser storage to save this area.'
      : 'Could not download the map. Check your connection and try again.');
  } finally {
    busy = false;
    el('save-here').disabled = false;
  }
}

function refresh() {
  const [lat, lon] = saved.center.map(value => value.toFixed(6));
  download({ lat, lon }, saved.label);
}
function checkAge() {
  if (navigator.onLine && !document.hidden && saved && Date.now() - saved.time >= 86400000) refresh();
}
document.querySelector('form').onsubmit = event => {
  event.preventDefault();
  download({ city: el('city').value.trim() });
};
function stopLocation(reason = '') {
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchId = current = null;
  el('locate').textContent = 'Use my location';
  el('position').textContent = reason;
  updatePosition();
}
function saveHere() {
  if (!current || !navigator.onLine) return;
  download({ lat: current[0].toFixed(5), lon: current[1].toFixed(5) }, 'Saved location');
}
el('save-here').onclick = saveHere;
el('locate').onclick = () => {
  if (watchId != null) return stopLocation();
  if (!navigator.geolocation) return stopLocation('Location unavailable. Search by city instead.');
  el('position').textContent = 'Finding your location…';
  el('locate').textContent = 'Stop using location';
  let first = true;
  watchId = navigator.geolocation.watchPosition(({ coords }) => {
    current = [coords.latitude, coords.longitude];
    accuracy = Math.round(coords.accuracy);
    updatePosition();
    if (first && !saved) saveHere();
    if (first && map && origin !== saved.center) map.panTo(current);
    first = false;
  }, error => {
    if (error.code === 1) return stopLocation('Allow location access in your browser to show your position.');
    current = null;
    updatePosition();
    el('position').textContent = 'Waiting for a location fix. Try moving outdoors.';
  },
  { enableHighAccuracy: true, maximumAge: 0, timeout: 30000 });
};
window.addEventListener('pagehide', () => stopLocation());
window.addEventListener('online', updatePosition);
window.addEventListener('offline', updatePosition);
el('refresh').onclick = refresh;
el('group').onchange = showPlaces;
el('filter').oninput = showPlaces;
try {
  saved = JSON.parse(localStorage.getItem(storageKey));
  if (saved) draw();
} catch {
  message('Unable to open saved data. Check browser storage and save again.');
}
window.addEventListener('online', checkAge);
document.addEventListener('visibilitychange', checkAge);
setInterval(checkAge, 3600000);
checkAge();
