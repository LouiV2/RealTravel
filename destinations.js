const destinations = [
  {
    name: 'Chiang Mai', country: 'Thailand', aliases: ['chiang mai', 'thailand', 'chiang mai, thailand'],
    image: 'https://images.unsplash.com/photo-1528181304800-259b08848526?auto=format&fit=crop&w=1500&q=85',
    description: 'Temple courtyards, mountain air, and a bowl of khao soi worth the trip.',
    flight: 850, stay: 35,
    activities: [['Attractions', 'Wat Chedi Luang'], ['Parks', 'Doi Inthanon National Park'], ['Food', 'Khao Soi Khun Yai'], ['Activities', 'Thai cooking class']],
    treasures: [['Wat Pha Lat', 'A forest temple tucked into the foothills above town.'], ['Baan Kang Wat', 'An artists’ village with ceramics, studios, and little cafés.']]
  },
  {
    name: 'Beijing', country: 'China', aliases: ['beijing', 'china', 'beijing, china'],
    image: 'https://images.unsplash.com/photo-1547981609-4b6bfe67ca0b?auto=format&fit=crop&w=1200&q=85',
    description: 'Imperial gardens, winding hutongs, and long afternoons around the lakes.',
    flight: 930, stay: 60,
    activities: [['Attractions', 'Forbidden City'], ['Parks', 'Jingshan Park'], ['Food', 'Siji Minfu Roast Duck'], ['Activities', 'Mutianyu Great Wall walk']],
    treasures: [['Wudaoying Hutong', 'A narrow lane near the Lama Temple with cafés and independent shops.']]
  },
  {
    name: 'Krabi', country: 'Thailand', aliases: ['krabi', 'krabi, thailand'],
    image: 'https://images.unsplash.com/photo-1506665531195-3566af2b4dfa?auto=format&fit=crop&w=1200&q=85',
    description: 'Limestone cliffs, longtail boats, and beaches between the headlands.',
    flight: 970, stay: 45,
    activities: [['Beaches', 'Railay Beach'], ['Parks', 'Than Bok Khorani National Park'], ['Food', 'Krabi Town Night Market'], ['Activities', 'Ao Thalane kayaking']],
    treasures: [['Koh Klang', 'A quieter island across the river from Krabi Town.']]
  }
];

module.exports = { destinations };
