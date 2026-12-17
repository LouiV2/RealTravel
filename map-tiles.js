const zoom = 14;
const size = 2 ** zoom;
const column = lon => Math.floor((lon + 180) / 360 * size);
const row = lat => Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) * size / 2);

async function readTiles([lat, lon], dy, dx, signal) {
  // Keep ESM-only decoders out of server startup and inside the map fallback boundary.
  const [{ VectorTile }, { default: Pbf }] = await Promise.all([
    import('@mapbox/vector-tile'),
    import('pbf')
  ]);
  const left = column(lon - dx), right = column(lon + dx);
  const top = row(lat + dy), bottom = row(lat - dy);
  if ((right - left + 1) * (bottom - top + 1) > 12 || left < 0 || right >= size) return null;
  const metadata = await fetch('https://tiles.openfreemap.org/planet', { signal });
  if (!metadata.ok) return null;
  const template = (await metadata.json()).tiles[0];
  if (!template.startsWith('https://tiles.openfreemap.org/planet/')) return null;
  const elements = [];
  const seen = new Set();
  async function readTile(x, y) {
    const url = template.replace('{z}', zoom).replace('{x}', x).replace('{y}', y);
    const response = await fetch(url, { signal });
    if (!response.ok) throw Error('Tile unavailable');
    const bytes = new Uint8Array(await response.arrayBuffer());
    const { layers } = new VectorTile(new Pbf(bytes));
    for (const key of ['transportation', 'waterway', 'poi', 'aerodrome_label']) {
      const layer = layers[key];
      if (!layer) continue;
      for (let i = 0; i < layer.length; i++) {
        const feature = layer.feature(i);
        const props = feature.properties;
        const name = props.name_en || props.name || '';
        const airport = key === 'aerodrome_label';
        const type = airport ? 'airport' : props.subclass || props.class;
        const { geometry } = feature.toGeoJSON(x, y, zoom);
        if ((key === 'poi' || airport) && geometry.type === 'Point') {
          const [px, py] = geometry.coordinates;
          if (!type || Math.hypot((px - lon) / dx, (py - lat) / dy) > 1) continue;
          const id = [name, type, px.toFixed(5), py.toFixed(5)].join('|');
          if (seen.has(id)) continue;
          seen.add(id);
          const kind = ['shop', 'grocery', 'clothing', 'office'].includes(props.class) ? 'shop' : 'amenity';
          elements.push({ tags: { name, [kind]: type, iata: props.iata }, lat: py, lon: px });
        } else if (feature.type === 2 && key !== 'poi') {
          const lines = geometry.type === 'LineString' ? [geometry.coordinates] : geometry.coordinates;
          for (const line of lines) {
            if (!line.some(([px, py]) => Math.abs(px - lon) <= dx && Math.abs(py - lat) <= dy)) continue;
            const tags = key === 'waterway' ? { name, waterway: true } : { name, highway: props.class };
            tags.foot = props.foot;
            tags.access = props.access;
            tags.layer = props.layer;
            tags.subclass = props.subclass;
            elements.push({ tags, geometry: line.map(([lon, lat]) => ({ lat, lon })) });
          }
        }
      }
    }
  }
  const tasks = [];
  for (let x = left; x <= right; x++) {
    for (let y = top; y <= bottom; y++) tasks.push(readTile(x, y));
  }
  await Promise.all(tasks);
  return elements.length ? elements : null;
}

module.exports = readTiles;
