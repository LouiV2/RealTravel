const destinations = [
  {
    name: 'Chiang Mai', country: 'Thailand', aliases: ['chiang mai', 'thailand', 'chiang mai, thailand'],
    image: 'https://images.unsplash.com/photo-1528181304800-259b08848526?auto=format&fit=crop&w=1500&q=85',
    description: 'Temple courtyards, mountain air, and a bowl of khao soi worth the trip.',
    flight: 850, stay: 35,
    flightExamples: [720, 800, 890, 1050, 1320, 1680],
    stayExamples: [12, 25, 40, 55, 95, 180],
    activities: [['Attractions', 'Wat Chedi Luang'], ['Parks', 'Doi Inthanon National Park'], ['Food', 'Khao Soi Khun Yai'], ['Activities', 'Thai cooking class']],
    treasures: [['Wat Pha Lat', 'A forest temple tucked into the foothills above town.'], ['Baan Kang Wat', 'An artists’ village with ceramics, studios, and little cafés.']]
  },
  {
    name: 'Beijing', country: 'China', aliases: ['beijing', 'china', 'beijing, china'],
    image: 'https://images.unsplash.com/photo-1547981609-4b6bfe67ca0b?auto=format&fit=crop&w=1200&q=85',
    description: 'Imperial gardens, winding hutongs, and long afternoons around the lakes.',
    flight: 930, stay: 60,
    flightExamples: [790, 880, 980, 1170, 1480, 1890],
    stayExamples: [20, 38, 60, 85, 125, 230],
    activities: [['Attractions', 'Forbidden City'], ['Parks', 'Jingshan Park'], ['Food', 'Siji Minfu Roast Duck'], ['Activities', 'Mutianyu Great Wall walk']],
    treasures: [['Wudaoying Hutong', 'A narrow lane near the Lama Temple with cafés and independent shops.']]
  },
  {
    name: 'Krabi', country: 'Thailand', aliases: ['krabi', 'krabi, thailand'],
    image: 'https://images.unsplash.com/photo-1506665531195-3566af2b4dfa?auto=format&fit=crop&w=1200&q=85',
    description: 'Limestone cliffs, longtail boats, and beaches between the headlands.',
    flight: 970, stay: 45,
    flightExamples: [830, 920, 1030, 1220, 1530, 1950],
    stayExamples: [14, 30, 50, 72, 120, 220],
    activities: [['Beaches', 'Railay Beach'], ['Parks', 'Than Bok Khorani National Park'], ['Food', 'Krabi Town Night Market'], ['Activities', 'Ao Thalane kayaking']],
    treasures: [['Koh Klang', 'A quieter island across the river from Krabi Town.']]
  },
  {
    name: 'Paris', country: 'France', aliases: ['paris', 'paris, france'],
    flight: 650, stay: 125,
    flightExamples: [440, 550, 690, 820, 1080, 1450],
    stayExamples: [38, 85, 130, 165, 220, 350],
    activities: [], treasures: []
  },
  {
    name: 'Tokyo', country: 'Japan', aliases: ['tokyo', 'tokyo, japan'],
    flight: 1050, stay: 95,
    flightExamples: [790, 920, 1100, 1280, 1580, 2050],
    stayExamples: [28, 58, 95, 130, 175, 290],
    activities: [], treasures: []
  },
  {
    name: 'Cape Town', country: 'South Africa', aliases: ['cape town', 'cape town, south africa'],
    flight: 1150, stay: 85,
    flightExamples: [930, 1050, 1200, 1380, 1690, 2150],
    stayExamples: [22, 48, 80, 110, 160, 270],
    activities: [], treasures: []
  },
  {
    name: 'Lima', country: 'Peru', aliases: ['lima', 'lima, peru'],
    flight: 650, stay: 55,
    flightExamples: [410, 520, 650, 790, 960, 1250],
    stayExamples: [15, 30, 55, 75, 110, 190],
    activities: [], treasures: []
  }
];

module.exports = { destinations };
