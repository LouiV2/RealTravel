const destinations = [
  {
    name: 'Jamaica', country: '', aliases: ['jamaica', 'jamiaca', 'jamacia'],
    activities: [], treasures: []
  },
  {
    name: 'Chiang Mai', country: 'Thailand', aliases: ['chiang mai', 'chiang mai, thailand'],
    sampleReviews: [
      { rating: 5, text: 'I started the morning at Wat Chedi Luang and found a bowl of khao soi for lunch. Staying in the Old City made it easy to wander back to the hotel between stops.' },
      { rating: 5, text: 'Wat Pha Lat was my favorite part of the trip. I went early and spent longer listening to the water than I did taking pictures.' },
      { rating: 4, text: 'The Sunday market was fun for snacks and handmade gifts. It got crowded later, so next time I’d go close to opening.' }
    ],
    image: 'https://images.unsplash.com/photo-1528181304800-259b08848526?auto=format&fit=crop&w=1500&q=85',
    description: 'Temple courtyards, mountain air, and a bowl of khao soi worth the trip.',
    flight: 850, stay: 35,
    flightExamples: [720, 800, 890, 1050, 1320, 1680],
    stayExamples: [12, 25, 40, 55, 95, 180],
    activities: [['Attractions', 'Wat Chedi Luang'], ['Parks', 'Doi Inthanon National Park'], ['Food', 'Khao Soi Khun Yai'], ['Activities', 'Thai cooking class']],
    treasures: [['Wat Pha Lat', 'A forest temple tucked into the foothills above town.'], ['Baan Kang Wat', 'An artists’ village with ceramics, studios, and little cafés.']]
  },
  {
    name: 'Beijing', country: 'China', aliases: ['beijing', 'beijing, china'],
    sampleReviews: [
      { rating: 5, text: 'I set aside most of the day for the Forbidden City and finished at Jingshan Park. Seeing the rooftops from above put the whole visit in perspective.' },
      { rating: 5, text: 'Mutianyu was the highlight for me. I took fewer photos once I realized I could just stop and watch the wall disappear over the hills.' },
      { rating: 4, text: 'The afternoons I left open for wandering the hutongs ended up being my favorite. I’d still plan the big museum visits separately.' }
    ],
    image: 'https://images.unsplash.com/photo-1547981609-4b6bfe67ca0b?auto=format&fit=crop&w=1200&q=85',
    description: 'Imperial gardens, winding hutongs, and long afternoons around the lakes.',
    flight: 930, stay: 60,
    flightExamples: [790, 880, 980, 1170, 1480, 1890],
    stayExamples: [20, 38, 60, 85, 125, 230],
    activities: [['Attractions', 'Forbidden City', 'https://intl.dpm.org.cn/'], ['Parks', 'Jingshan Park'], ['Food', 'Siji Minfu Roast Duck'], ['Activities', 'Mutianyu Great Wall walk', 'https://en.mutianyugreatwall.com/']],
    treasures: [['Wudaoying Hutong', 'A narrow lane near the Lama Temple with cafés and independent shops.']]
  },
  {
    name: 'Krabi', country: 'Thailand', aliases: ['krabi', 'krabi, thailand'],
    sampleReviews: [
      { rating: 5, text: 'I took a longtail boat to Railay and spent the afternoon watching the cliffs change color. I’m glad I left a whole day for it.' },
      { rating: 5, text: 'Kayaking through Ao Thalane was a nice change from beach days. The quiet stretches through the mangroves were the best part.' },
      { rating: 4, text: 'I liked having dinner at the Krabi Town Night Market. Staying in town worked well for food, though I’d stay closer to the beach on a shorter trip.' }
    ],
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
    sampleReviews: [
      { rating: 5, text: 'My favorite morning was a bakery breakfast followed by a long walk along the Seine. Leaving a few hours unplanned made the trip feel less rushed.' },
      { rating: 5, text: 'I spent half a day at the Musée d’Orsay and still wanted more time. One museum and an evening walk was plenty for that day.' },
      { rating: 4, text: 'I loved exploring Montmartre in the morning. By afternoon it felt busier, and I was glad I’d already had time to wander.' }
    ],
    flight: 650, stay: 125,
    flightExamples: [440, 550, 690, 820, 1080, 1450],
    stayExamples: [38, 85, 130, 165, 220, 350],
    activities: [], treasures: []
  },
  {
    name: 'Tokyo', country: 'Japan', aliases: ['tokyo', 'tokyo, japan'],
    sampleReviews: [
      { rating: 5, text: 'Tokyo felt easier once I planned around one neighborhood at a time. I spent a whole evening in Shibuya and found dinner down a side street.' },
      { rating: 5, text: 'I paired an early visit to Sensō-ji with a slow walk through Asakusa. That morning was a lovely contrast to the busier evenings.' },
      { rating: 4, text: 'I packed too much into my first day. Leaving room for a long lunch and a few unplanned stops made the rest of the trip better.' }
    ],
    flight: 1050, stay: 95,
    flightExamples: [790, 920, 1100, 1280, 1580, 2050],
    stayExamples: [28, 58, 95, 130, 175, 290],
    activities: [], treasures: []
  },
  {
    name: 'Cape Town', country: 'South Africa', aliases: ['cape town', 'cape town, south africa'],
    sampleReviews: [
      { rating: 5, text: 'I kept my Table Mountain day flexible and went when the sky cleared. The view was worth building a little extra time into the trip.' },
      { rating: 5, text: 'I spent an afternoon walking the Sea Point Promenade and stayed for sunset. It was one of the simplest and best parts of the trip.' },
      { rating: 4, text: 'Kirstenbosch was a lovely way to slow down after a busy stretch of sightseeing. I’d leave more time to explore the gardens next visit.' }
    ],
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
