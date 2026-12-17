function bangkokAirports(input) {
  const query = input.toLowerCase().replace(/[,().]/g, ' ').trim().replace(/\s+/g, ' ')
    .replace(/ (thailand|thialand|th)$/, '');
  const airports = [
    { code: 'BKK', name: 'Suvarnabhumi Airport (BKK)', latitude: 13.69152, longitude: 100.75089 },
    { code: 'DMK', name: 'Don Mueang International Airport (DMK)', latitude: 13.91258, longitude: 100.60675 }
  ];
  if (/^bangkok (international )?airports?$/.test(query)) return airports;
  const key = query.replace(/^bangkok /, '').replace(/ (international )?airport$/, '');
  if (['bkk', 'suvarnabhumi', 'suvarnabhumi airport bkk'].includes(key)) return [airports[0]];
  if (['dmk', 'don mueang', 'don muang', 'don mueang international airport dmk'].includes(key)) return [airports[1]];
  return [];
}

if (typeof module !== 'undefined') module.exports = bangkokAirports;
