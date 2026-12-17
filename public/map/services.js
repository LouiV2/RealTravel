// Shared by the API and the browser so previously saved maps use the same filters.
function serviceCategory(type) {
  const value = type.toLowerCase().replaceAll('_', ' ').trim();
  if (/^(police|police station|police office|police box|sheriff|fire station|fire brigade|ambulance station|rescue station|lifeguard|lifeguard tower|mountain rescue|coast guard|emergency services|emergency phone|public safety)$/.test(value)) {
    return 'Police & public safety';
  }
  if (/^(bus stop|bus station|bus terminal|taxi|taxi stand|taxi rank|station|train station|train station entrance|railway station|halt|subway|subway station|subway entrance|metro|metro station|tram stop|light rail|ferry terminal|ferry stop|transit station|public transport station)$/.test(value)) {
    return 'Transport';
  }
  return null;
}

if (typeof module !== 'undefined') module.exports = serviceCategory;
