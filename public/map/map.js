const el = id => document.getElementById(id);
function message(text, offlineReady = false) {
  const status = el('message');
  status.classList.toggle('offline-ready', offlineReady);
  status.textContent = text;
}
const activeMapKey = 'realtravel.activeMap';
let library = [];
const ready = navigator.serviceWorker?.register('/map/sw.js')
  .then(registration => {
    // The site-wide currency worker may already be ready before the map is installed.
    if (registration.active) return true;
    const worker = registration.installing || registration.waiting;
    if (!worker) return false;
    return new Promise(resolve => {
      function check() {
        if (worker.state === 'activated' || worker.state === 'redundant') {
          worker.removeEventListener('statechange', check);
          resolve(worker.state === 'activated');
        }
      }
      worker.addEventListener('statechange', check);
      check();
    });
  }).catch(() => false);
let saved, map, markers, busy = false;
const textNode = text => document.createTextNode(text);
let watchId, current, dot, origin, accuracy;

function updatePosition() {
  const inside = Boolean(current && saved && map.distance(saved.center, current) <= 1000);
  el('save-here').hidden = !current || !navigator.onLine || inside;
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
    if (destination) directions(destination, false);
  }
  dot.bringToFront();
}

const categories = [
  ['Airports', '#185698', /^(airport|aerodrome|airport terminal)$/, 'M12 2q2 0 2 3v4l8 5v2l-8-2v4l3 2v2l-5-1-5 1v-2l3-2v-4l-8 2v-2l8-5V5q0-3 2-3Z'],
  ['Hotels', '#374ba1', /^(hotel|motel|resort)$/, 'M4 21V3h16v18M2 21h20M8 7h2m4 0h2M8 11h2m4 0h2M10 21v-5h4v5'],
  ['Hostels', '#80378b', /^hostel$/, 'M3 3v18M21 3v18M3 9h18M3 18h18M6 6h4M6 15h4M16 9v12m0-8h5'],
  ['Other stays', '#654896', /^(guest house|apartments?|chalet|lodging|camp site|bed and breakfast)$/, 'M2 11l10-8 10 8M5 9v12h14V9M10 21v-7h4v7'],
  ['Restaurants', '#b44020', /^(restaurant|fast food|food court|food)$/, 'M4 3v6q0 3 4 3t4-3V3M8 3v18M20 21V3q-5 3-4 11h4'],
  ['Cafés', '#875026', /^(cafe|coffee|coffee shop|bakery|ice cream)$/, 'M3 8h14v5a5 5 0 0 1-5 5H8a5 5 0 0 1-5-5zM17 9h2a3 3 0 0 1 0 6h-2M3 21h15M8 3v2m5-2v2'],
  ['Nightlife', '#a42a62', /^(pub|bar|nightclub|biergarten)$/, 'M2 4h20L12 14zM12 14v7M7 21h10M7 9h10'],
  ['Shopping', '#17664d', /^(shop|mall|clothes|supermarket|convenience|marketplace|grocery|department store)$/, 'M5 8h14l2 13H3zM9 11V6a3 3 0 0 1 6 0v5'],
  ['Sights', '#96600b', /^(museum|gallery|attraction|viewpoint|monument|park|memorial|zoo|theatre|castle|tourism|artwork|temple|place of worship)$/, 'M2 9l10-6 10 6zM6 12v6m6-6v6m6-6v6M3 21h18'],
  ['Transport', '#006886', null, 'M5 18V5q0-2 2-2h10q2 0 2 2v13zM5 12h14M8 15h1m6 0h1M7 18v3m10-3v3'],
  ['Police & public safety', '#263f79', null, 'M12 2l9 4v5q0 7-9 11-9-4-9-11V6zM8 11l3 3 5-6'],
  ['Health', '#ab2337', /^(hospital|clinic|pharmacy|doctors|dentist|healthcare)$/, 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z'],
  ['Banks', '#21665f', /^(bank|bureau de change|money exchange)$/, 'M2 5h20v14H2zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M5 12h1m12 0h1'],
  ['ATMs', '#345879', /^atm$/, 'M3 10V3h18v7M6 7h12M8 7v14h8V7M10 14a2 2 0 1 0 4 0 2 2 0 1 0-4 0'],
  ['Other', '#485767', null, 'M12 21s-8-7-8-12a8 8 0 1 1 16 0c0 5-8 12-8 12zM15 9a3 3 0 1 1-6 0 3 3 0 1 1 6 0']
].map(([label, color, pattern, path]) => ({
  label, pattern,
  icon: `<span class="symbol" style="background:${color}" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="${path}"/></svg></span>`
}));

function categoryFor(place) {
  const service = serviceCategory(place.type);
  if (service) return categories.find(c => c.label === service);
  return categories.find(c => c.pattern?.test(place.type.replaceAll('_', ' ').toLowerCase())) ||
    categories.find(c => c.label === (place.group === 'Businesses' ? 'Shopping' : 'Other'));
}

const preferenceKey = 'realtravel.map.categories';
const hideAtms = el('hide-atms');
const selected = new Set();
try {
  hideAtms.checked = localStorage.getItem('realtravel.map.hideAtms') === 'true';
  const labels = JSON.parse(localStorage.getItem(preferenceKey));
  if (Array.isArray(labels)) {
    if (labels.includes('Money')) labels.push('Banks', 'ATMs');
    for (const c of categories) if (labels.includes(c.label)) selected.add(c.label);
  }
} catch { /* Keep all categories visible if storage is unavailable. */ }

function syncButtons() {
  for (const button of el('categories').children) {
    const active = button.value ? selected.has(button.value) : !selected.size;
    button.setAttribute('aria-pressed', String(active));
  }
}
function applyPreferences() {
  if (hideAtms.checked) selected.delete('ATMs');
  syncButtons();
  try {
    localStorage.setItem(preferenceKey, JSON.stringify([...selected]));
    localStorage.setItem('realtravel.map.hideAtms', String(hideAtms.checked));
  } catch {
    message('Preferences apply only to this visit. Browser storage is unavailable.');
  }
  showPlaces();
}
hideAtms.onchange = applyPreferences;
for (const { label, icon } of [{ label: '', icon: '' }, ...categories]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.value = label;
  button.innerHTML = icon + (label || 'All places');
  button.onclick = () => {
    if (!label || label === 'ATMs') hideAtms.checked = false;
    if (!label) selected.clear();
    else if (selected.has(label)) selected.delete(label);
    else selected.add(label);
    applyPreferences();
  };
  el('categories').append(button);
}
syncButtons();

let visiblePlaces = [];
function placeContent(p) {
  const content = document.createElement('span');
  const details = document.createElement('small');
  details.textContent = [p.distance + ' m', p.name && p.type, p.address].filter(Boolean).join(' · ');
  content.append(textNode(p.name || p.type), details);
  return content;
}

function streetLabels(center) {
  const size = map.getSize();
  const screen = L.bounds([12, 12], [size.x - 12, size.y - 12]);
  const candidates = [];
  for (const road of saved.roads) {
    if (!road.name || /^(water|rail|transit|ferry|aerialway)$/.test(road.type)) continue;
    let a = map.latLngToContainerPoint(road.points[0]);
    for (let i = 1; i < road.points.length; i++) {
      const b = map.latLngToContainerPoint(road.points[i]);
      const clipped = L.LineUtil.clipSegment(a, b, screen);
      a = b;
      if (!clipped) continue;
      const [start, end] = clipped;
      const length = start.distanceTo(end);
      if (length < 24) continue;
      const angle = Math.atan2(end.y - start.y, end.x - start.x) * 180 / Math.PI;
      const major = /^(primary|secondary|tertiary|trunk|motorway)$/.test(road.type);
      for (const fraction of length > 140 ? [0.5, 0.25, 0.75] : [0.5]) {
        const point = start.add(end.subtract(start).multiplyBy(fraction));
        candidates.push({ point, length, name: road.name, priority: length + (major ? 100 : 0),
          angle: angle > 90 ? angle - 180 : angle < -90 ? angle + 180 : angle });
      }
    }
  }
  const boxes = [];
  const names = new Set();
  const context = document.createElement('canvas').getContext('2d');
  context.font = '600 12px system-ui';
  for (const { point, name, angle, length } of candidates.sort((a, b) => b.priority - a.priority)) {
    if (boxes.length >= Math.ceil(size.x * size.y / 19000)) break;
    if (names.has(name)) continue;
    const half = context.measureText(name).width / 2 + 5;
    if (length < half * 0.7) continue;
    const radians = angle * Math.PI / 180;
    const pad = L.point(half * Math.abs(Math.cos(radians)) + 10, half * Math.abs(Math.sin(radians)) + 10);
    const box = L.bounds(point.subtract(pad), point.add(pad));
    if (!screen.contains(box) || box.intersects(L.bounds(center.subtract([12, 12]), center.add([12, 12]))) ||
        boxes.some(other => other.intersects(box))) continue;
    if (point.x < 95 && point.y < 110 || box.max.y > size.y - 26) continue;
    const label = document.createElement('span');
    label.textContent = name;
    label.style.transform = 'translate(-50%, -50%) rotate(' + angle + 'deg)';
    const icon = L.divIcon({ className: 'street-label', html: label, iconSize: [0, 0] });
    L.marker(map.containerPointToLatLng(point), { icon, interactive: false, keyboard: false }).addTo(markers);
    names.add(name);
    boxes.push(box);
  }
  return boxes;
}

// Give the nearest places priority when icons would overlap at this zoom.
function renderIcons() {
  markers.clearLayers();
  const bounds = map.getBounds().pad(0.05);
  const occupied = [];
  const center = map.latLngToContainerPoint(dot.getLatLng());
  const labels = streetLabels(center);
  for (const p of visiblePlaces) {
    if (!bounds.contains(p.position)) continue;
    const point = map.latLngToContainerPoint(p.position);
    const anchor = point.distanceTo(center) < 28 ? [16, point.y <= center.y ? 44 : -12] : [16, 16];
    const iconCenter = point.add([0, 16 - anchor[1]]);
    if (visiblePlaces.length > 20 && occupied.length > 0 && labels.some(box =>
      box.intersects(L.bounds(iconCenter.subtract([16, 16]), iconCenter.add([16, 16]))))) continue;
    if (occupied.some(other => iconCenter.distanceTo(other) < 34)) continue;
    occupied.push(iconCenter);
    const title = [p.name, p.type].filter(Boolean).join(' · ');
    const icon = L.divIcon({ className: 'place-icon', html: p.category.icon, iconSize: [32, 32], iconAnchor: anchor });
    const marker = L.marker(p.position, { icon, title }).addTo(markers);
    marker.getElement().setAttribute('aria-label', title);
    marker.on('click', () => openPlace(p));
  }
}

function openPlace(p) {
  const content = placeContent(p);
  const button = document.createElement('button');
  button.textContent = 'Walking directions';
  button.onclick = () => directions(p, true);
  content.append(button);
  L.popup({ offset: [0, -12] }).setLatLng(p.position).setContent(content).openOn(map);
}

let destination, routeLayer, startedWithGPS;
function clearDirections() {
  routeLayer?.remove();
  routeLayer = destination = null;
  el('walk').hidden = true;
  el('steps').replaceChildren();
}
el('clear-walk').onclick = clearDirections;

function directions(place, initial) {
  map.closePopup();
  clearDirections();
  destination = place;
  if (initial) startedWithGPS = origin !== saved.center;
  el('walk').hidden = false;
  el('walk-title').textContent = 'Walk to ' + (place.name || place.type);
  const summary = el('walk-summary');
  if (initial) el('walk').scrollIntoView({ block: 'nearest' });
  if ((startedWithGPS || current) && origin === saved.center) {
    summary.textContent = 'Your location is unavailable or outside this map. Return to the saved area or select a new route.';
    return;
  }
  if (!saved.roads.some(road => 'walkable' in road)) {
    summary.textContent = 'Refresh this map once while online to download walking data.';
    return;
  }
  if (origin !== saved.center) startedWithGPS = true;
  const route = walkingRoute(saved.roads, origin, place.position, saved.center);
  if (!route) {
    summary.textContent = 'No connected walking route found within this saved area.';
    return;
  }
  const source = origin === saved.center ? 'saved center' : 'your location';
  summary.textContent = route.meters + ' m · About ' + Math.ceil(route.meters / 80) +
    ' min. Starts ' + route.startGap + ' m from ' + source + ' and ends ' + route.endGap + ' m from the destination.';
  for (const step of route.steps) {
    const li = document.createElement('li');
    li.textContent = step.text + ' · ' + Math.max(1, Math.round(step.length)) + ' m';
    el('steps').append(li);
  }
  const line = L.polyline(route.points, { color: '#3534bf', weight: 6, interactive: false });
  const finish = L.circleMarker(route.points.at(-1), { color: 'white', fillColor: '#3534bf', fillOpacity: 1, radius: 8 });
  routeLayer = L.layerGroup([line, finish]).addTo(map);
  dot.bringToFront();
  if (initial) map.fitBounds(line.getBounds().extend(origin).extend(place.position), { padding: [38, 38], maxZoom: 18 });
}

function airportOptions(container, airports) {
  container.replaceChildren();
  container.hidden = !airports.length;
  if (!airports.length) return;
  const note = document.createElement('p');
  note.textContent = 'Choose an airport to open or save.';
  container.append(note);
  for (const airport of airports) {
    const button = document.createElement('button');
    button.className = 'outline';
    const local = saved?.places.find(p => p.type === 'airport' && p.name.includes('(' + airport.code + ')'));
    const stored = library.some(item => item.id === airport.code);
    button.textContent = (local || stored ? 'Show ' : 'Save ') + airport.name + ' · ' + airport.country;
    button.onclick = () => {
      if (local) {
        el('map').scrollIntoView({ block: 'nearest' });
        map.setView(local.position, 16, { animate: false });
        openPlace({ ...local, distance: Math.round(map.distance(origin, local.position)) });
      } else if (stored) {
        openSaved(airport.code);
      } else if (!navigator.onLine) {
        note.textContent = 'Connect to the internet to save this airport area.';
      } else {
        el('city').value = airport.code;
        download({ city: airport.code });
      }
    };
    container.append(button);
  }
}

function showPlaces() {
  map.closePopup();
  const query = el('filter').value.trim().toLowerCase();
  const airports = ['atm', 'bar', 'pub', 'spa', 'gym'].includes(query) ? [] : findAirports(query);
  airportOptions(el('nearby-airports'), airports);
  if (!airports.length && /\bairports?\b/i.test(query) && query !== 'airport' && query !== 'airports') {
    const search = document.createElement('button');
    search.textContent = 'Search for airports near this city';
    search.onclick = () => {
      el('city').value = query;
      el('city').scrollIntoView({ block: 'center' });
      download({ city: query });
    };
    el('nearby-airports').hidden = false;
    el('nearby-airports').append(search);
  }
  const results = document.createDocumentFragment();
  visiblePlaces = saved.places.filter(p => (!selected.size || selected.has(p.category.label)) &&
    !(hideAtms.checked && p.category.label === 'ATMs') &&
    [p.name, p.type, p.address, p.category.label].join(' ').toLowerCase().includes(query))
    .map(p => ({ ...p, distance: Math.round(map.distance(origin, p.position)) }))
    .filter(p => p.distance <= 1000).sort((a, b) => a.distance - b.distance);
  el('count').textContent = visiblePlaces.length
    ? visiblePlaces.length + ' places · nearest first' : airports.length ? '' : 'No matches. Try All places or clear your search.';
  for (const p of visiblePlaces) {
    const button = document.createElement('button');
    button.innerHTML = p.category.icon;
    button.append(placeContent(p));
    button.onclick = () => {
      el('map').scrollIntoView({ block: 'nearest' });
      map.setView(p.position, 18, { animate: false });
      openPlace(p);
    };
    results.append(button);
  }
  el('results').replaceChildren(results);
  renderIcons();
}

function draw() {
  clearDirections();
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
  for (const p of saved.places) p.category = categoryFor(p);
  map.on('moveend', renderIcons);
  origin = null;
  updatePosition();
}

function areaName(item) {
  return item.label === 'Saved location' ? 'Location ' + item.center.map(n => n.toFixed(4)).join(', ') : item.label;
}

function renderLibrary() {
  el('library-note').textContent = library.length
    ? 'Choose a map to open it. Only the open map refreshes automatically when online.'
    : 'Save a city, airport or your location above to keep it here.';
  el('saved-maps').replaceChildren();
  for (const item of library) {
    const row = document.createElement('li');
    const active = saved && mapLibrary.idFor(saved) === item.id;
    const open = document.createElement('button');
    open.className = 'open-map';
    if (active) {
      row.className = 'active';
      open.setAttribute('aria-current', 'true');
    }
    const date = document.createElement('small');
    date.textContent = (active ? 'Open · ' : '') + 'Saved ' + new Date(item.time).toLocaleDateString();
    open.append(textNode(areaName(item)), date);
    open.onclick = () => openSaved(item.id);
    const remove = document.createElement('button');
    remove.className = 'remove-map';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove ' + areaName(item));
    remove.onclick = async () => {
      if (busy || !confirm('Remove ' + areaName(item) + ' from this browser?')) return;
      busy = true;
      try {
        await mapLibrary.remove(item.id);
        if (active) {
          clearDirections();
          map.remove();
          saved = map = null;
          el('area').hidden = true;
          localStorage.removeItem(activeMapKey);
          updatePosition();
        }
        library = library.filter(entry => entry.id !== item.id);
        if (!saved && library.length) activate(await mapLibrary.read(library[0].id));
        else renderLibrary();
        airportOptions(el('airport-options'), []);
        message('Map removed.');
      } catch {
        message('Could not update the saved map list. Reload this page to try again.');
      } finally {
        busy = false;
      }
    };
    row.append(open, remove);
    el('saved-maps').append(row);
  }
}

function activate(area) {
  if (!area) throw Error('Map unavailable');
  saved = area;
  localStorage.setItem(activeMapKey, mapLibrary.idFor(area));
  airportOptions(el('airport-options'), []);
  el('filter').value = '';
  draw();
  renderLibrary();
}

async function openSaved(id) {
  if (busy) return message('Please wait for the current map to finish saving.');
  busy = true;
  try {
    activate(await mapLibrary.read(id));
    el('city').value = '';
    message('Opened saved map.');
    el('area').scrollIntoView({ block: 'start' });
  } catch {
    message('Could not open this map. Reload the page to update the list.');
    return;
  } finally {
    busy = false;
  }
  checkAge();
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
    if (data.airports) {
      airportOptions(el('airport-options'), data.airports);
      return message(data.nearby ? 'Showing passenger airports within 100 km of the city.' : 'Choose an airport above.');
    }
    const next = { ...data, label: data.label || label, time: Date.now() };
    await mapLibrary.save(next);
    library = (await mapLibrary.list()).sort((a, b) => b.time - a.time);
    activate(next);
    const airport = params.city && findAirports(params.city)[0];
    if (airport) {
      const place = saved.places.find(p => p.type === 'airport' && p.name.includes('(' + airport.code + ')'));
      if (place) openPlace({ ...place, distance: Math.round(map.distance(origin, place.position)) });
      el('map').scrollIntoView({ block: 'nearest' });
    }
    if (await ready) message('Ready offline.', true);
    else message('Map stored, but offline page access is unavailable.');
  } catch (error) {
    message(error.name === 'QuotaExceededError' ? 'Not enough browser storage to save this area.'
      : 'Could not download the map. Check your connection and try again.');
  } finally {
    busy = false;
    el('save-here').disabled = false;
  }
}

function refresh() {
  if (saved.airportCode) return download({ city: saved.airportCode });
  const [lat, lon] = saved.center.map(value => value.toFixed(6));
  download({ lat, lon }, saved.label);
}
function checkAge() {
  if (navigator.onLine && !document.hidden && saved && Date.now() - saved.time >= 86400000) refresh();
}
el('city').oninput = () => airportOptions(el('airport-options'), findAirports(el('city').value));
document.querySelector('form').onsubmit = event => {
  event.preventDefault();
  const airports = findAirports(el('city').value);
  if (airports.length > 1 || (airports.length && !navigator.onLine)) {
    airportOptions(el('airport-options'), airports);
    el('airport-options').querySelector('button').focus();
    return;
  }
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
el('filter').oninput = showPlaces;
async function restoreMaps() {
  busy = true;
  try {
    await mapLibrary.migrate();
    library = (await mapLibrary.list()).sort((a, b) => b.time - a.time);
    const id = localStorage.getItem(activeMapKey);
    const latest = library.find(item => item.id === id) || library[0];
    if (latest) activate(await mapLibrary.read(latest.id));
    else renderLibrary();
  } catch {
    el('library-note').textContent = 'Unable to open saved maps. Check browser storage and reload.';
  } finally {
    busy = false;
  }
  checkAge();
}
window.addEventListener('online', checkAge);
document.addEventListener('visibilitychange', checkAge);
setInterval(checkAge, 3600000);
restoreMaps();
