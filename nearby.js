const readTiles = require('./map-tiles');
const serviceCategory = require('./public/map/services');
const findAirports = require('./public/map/airports');
const { findWeatherLocation } = require('./weather');

module.exports = async function nearby(req, res) {
  res.set('Cache-Control', 'no-store');
  const { city, lat, lon } = req.query;
  const coordinate = (value, limit) => typeof value === 'string' &&
    /^-?\d{1,3}(?:\.\d{1,7})?$/.test(value) && Math.abs(Number(value)) <= limit;
  const valid = city !== undefined
    ? typeof city === 'string' && city.length <= 100 && /\p{L}/u.test(city) &&
      /^[\p{L}\p{M}\d .,'\u2019()-]+$/u.test(city) && Object.keys(req.query).length === 1
    : coordinate(lat, 85) && coordinate(lon, 180) && Object.keys(req.query).length === 2;
  if (!valid) return res.status(400).json({ error: 'Enter a city or valid coordinates.' });

  try {
    const signal = AbortSignal.timeout(25000);
    const airports = city ? findAirports(city) : [];
    if (airports.length > 1) return res.json({ airports });
    if (city && !airports.length && /\bairports?\b/i.test(city)) {
      const town = city.replace(/\b(international|intl|airports?)\b/gi, ' ').trim();
      const place = town && await findWeatherLocation(town, '', signal);
      const nearby = place && findAirports.near(place);
      if (nearby?.length) return res.json({ airports: nearby, nearby: true });
      return res.status(404).json({ error: 'No airport found. Try a city and country or a three-letter airport code.' });
    }
    const location = airports[0] || (city ? await findWeatherLocation(city, '', signal) : null);
    if (city && !location) return res.status(404).json({ error: 'City not found. Check the spelling or try the city name alone.' });
    const center = [location?.latitude ?? Number(lat), location?.longitude ?? Number(lon)];
    // A bounding box uses the spatial index. The browser filters exact distances.
    const [y, x] = center;
    const dy = 1 / 110;
    const dx = dy / Math.cos(y * Math.PI / 180);
    const around = '(' + [y - dy, x - dx, y + dy, x + dx].map(n => n.toFixed(6)).join(',') + ')';
    const query = '[out:json][timeout:18];(way[highway]' + around +
      ';way[waterway]' + around + ';);out body geom' + around + ';(' +
      'nwr[amenity~"^(restaurant|cafe|bar|pub|fast_food|pharmacy|bank|hospital|clinic|atm|fuel|police|fire_station|bus_station|taxi|ferry_terminal)$"]' + around +
      ';nwr[highway=bus_stop]' + around + ';nwr[public_transport=station]' + around +
      ';nwr[railway~"^(station|halt|tram_stop|subway_entrance)$"]' + around +
      ';nwr[emergency~"^(ambulance_station|lifeguard|lifeguard_tower|mountain_rescue|rescue_station)$"]' + around +
      ';nwr[tourism~"^(hostel|hotel|guest_house|motel|museum|attraction)$"]' + around +
      ';nwr[aeroway~"^(aerodrome|terminal)$"]' + around +
      ';nwr[shop]' + around + ';nwr[office][name]' + around + ';);out body center;';
    let elements = await readTiles(center, dy, dx,
      AbortSignal.any([signal, AbortSignal.timeout(8000)])).catch(() => null);
    for (const host of ['overpass-api.de', 'overpass.private.coffee']) {
      if (elements) break;
      const url = new URL('https://' + host + '/api/interpreter');
      url.searchParams.set('data', query);
      try {
        const response = await fetch(url, {
          signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
          headers: { 'User-Agent': 'RealTravel/1.0 (github.com/LouiV2/RealTravel)' }
        });
        if (!response.ok) continue;
        const data = await response.json();
        if (!data.remark && data.elements?.length) {
          elements = data.elements;
          break;
        }
      } catch (error) {
        if (signal.aborted) throw error;
      }
    }
    if (!elements) throw Error('Map unavailable');

    const roads = [], places = [];
    for (const { tags, geometry, center: point, lat, lon } of elements) {
      const name = tags.name || tags['name:en'] || '';
      if (geometry) {
        // Clipped ways can contain gaps outside the requested bounds.
        const walkable = /^(minor|residential|living_street|unclassified|pedestrian|footway|path|steps|service|tertiary|secondary|primary)$/.test(tags.highway) &&
          !/^(no|private|customers|destination|restricted|0)$/.test(String(tags.access)) &&
          !/^(no|private|use_sidepath)$/.test(tags.foot) &&
          !/^(platform|cycleway|bridleway)$/.test(tags.subclass) && tags.area !== 'yes';
        let points = [];
        for (const p of [...geometry, null]) {
          if (p) points.push([p.lat, p.lon]);
          else {
            if (points.length > 1) roads.push({ name, type: tags.waterway ? 'water' : tags.highway,
              walkable, layer: Number(tags.layer) || 0, points });
            points = [];
          }
        }
        continue;
      }
      const position = point ? [point.lat, point.lon] : [lat, lon];
      if (!position.every(Number.isFinite)) continue;
      const type = tags.aeroway === 'terminal' ? 'airport terminal'
        : tags.aeroway === 'aerodrome' ? 'airport'
        : tags.tourism || tags.shop || tags.amenity || tags.office || tags.emergency ||
          tags.railway || tags.public_transport || tags.highway;
      const group = serviceCategory(type) || (type === 'airport' || type === 'airport terminal' ? 'Airports'
        : type === 'hostel' ? 'Hostels'
        : /^(hotel|guest_house|motel)$/.test(type) ? 'Other stays'
        : /^(restaurant|fast_food|cafe|pub|bar)$/.test(type) ? 'Food & drink'
        : tags.shop || tags.office ? 'Businesses' : 'Other');
      const address = [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ');
      const label = type === 'airport' && tags.iata ? (name || 'Airport') + ' (' + tags.iata + ')' : name;
      places.push({ name: label, type: type.replaceAll('_', ' '), group, position, address });
    }
    const airport = airports[0];
    if (airport && !places.some(p => p.type === 'airport' && p.name.includes('(' + airport.code + ')') &&
        Math.hypot(p.position[0] - center[0], (p.position[1] - center[1]) * Math.cos(y * Math.PI / 180)) < 0.0089)) {
      places.push({ name: airport.name, position: center, type: 'airport', group: 'Airports', address: '' });
    }
    res.json({ center, roads, places, airportCode: airport?.code,
      label: airport?.name || (location && [location.name, location.country_code === 'US' && location.admin1, location.country].filter(Boolean).join(', ')) });
  } catch {
    res.status(503).json({ error: 'Map data unavailable. Try again in a few minutes.' });
  }
};
