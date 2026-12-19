[GitHub repository](https://github.com/LouiV2/RealTravel) | [Deployed application](https://real-travel-chi.vercel.app/)

# Rules

- The server entry point is server.js in the repository root.
- Static files (HTML, CSS, JavaScript, images) are in the public folder.
- The front end uses plain HTML, CSS and JavaScript. No frameworks.
- The server uses Node.js with Express.
- Keys and passwords are read from environment variables and are never written in the code.
- The .env file and the node_modules folder are never committed.
- Each task ends with a commit and a push.
- Never use git reset or force push.

# Project proposal

RealTravel is a web application for researching destinations and planning trips. The idea grew out of backpacking in China and Thailand, where comparing flights and lodging was only the start of planning. Travelers also had to piece together itineraries from Google, Reddit, and Lonely Planet.

The app opens with “Where to?” and helps travelers compare flight and lodging prices for their destination. “Plot the Journey” opens a destination page where travelers can preview the area in Google Maps, research restaurants, excursions, attractions, parks, beaches, and other activities, and save an itinerary to their profile.

Travelers can rate a destination from one to five stars, write about their experiences, and upload photos for a scrapbook at the top of the destination page. Treasure Finds collects traveler-submitted tips that are hard to find through mainstream searches or destination websites. Travelers can keep their trips private or choose to share their itineraries and experiences with others.

A travel advisories section helps travelers check current guidance on political instability, civil unrest, and environmental disasters.

## Application requirements

1. Build an interactive front end with plain HTML, CSS, and JavaScript.
2. Send requests to an Express route and display its response. The server must reject empty, oversized, and malformed input, and the front end must display an error message.
3. Deploy the application to a public Vercel URL, redeploy on every push to the GitHub repository, and support phone and laptop screen sizes.
