# RealTravel

[GitHub repository](https://github.com/LouiV2/RealTravel) | [Deployed application](https://real-travel-chi.vercel.app/)

RealTravel is a destination field guide and itinerary planner built with HTML, CSS, JavaScript, and Express.

Search destinations, build and share itineraries, compare flights and stays, check travel guidance, convert currencies and save maps for offline use.

## Group members

- Louis Valderrama

## Run locally

Install Node.js 22 and Git. From a terminal, run:

```sh
git clone https://github.com/LouiV2/RealTravel.git
cd RealTravel
npm ci
npm start
```

Open http://localhost:3000. Run `npm test` for the HTTP integration tests.

## Test the application

See [TESTING.md](TESTING.md) for the deployed test cases, results and limitations. With Chrome installed, run `npx playwright-core install webkit` once, then `npm run test:app` for desktop and phone browser checks. The command uses the deployed site by default. Set `APP_TEST_URL` to override it. Live tests depend on third-party services and can consume API credits.

## Check the saved map

Run `npm run test:map` with Google Chrome installed and an internet connection. It checks the live site by default. Set `MAP_TEST_URL` to `http://localhost:3000` to test a running local server instead. The checks use isolated browser sessions, simulated coordinates, and live map data for Bangkok and Harrison, NJ. They simulate a day passing by changing the test copy's timestamp.

For mobile emulation, install WebKit with `npx playwright-core install webkit`, then run `npm run test:map -- --mobile`. The test taps through the homepage and map using Pixel 7, iPhone 13 and iPhone SE profiles in Chrome and WebKit. It checks portrait and landscape layouts, saved maps and offline use. GPS and network changes are simulated.

## Deploy to Vercel

Import `LouiV2/RealTravel` in Vercel with the Express framework preset and `main` as the production branch. Keep Git integration enabled for production deploys on main pushes and preview deploys for other branches. Ensure the production deployment is publicly accessible in Deployment Protection settings.

## Data and privacy

The Flights page compares dated USD economy offers for one adult. It checks published route pages from American Airlines, JetBlue, Alaska Airlines and Air Canada. These pages cover selected airports and dates and can change format or become unavailable. Each server instance caches successful lookups for ten minutes. Other dates are listed separately, and bookings are completed with the provider.

For broader exact-date searches, the server optionally uses Google Flights via SerpApi when `SERPAPI_KEY` is configured in the server environment. Dated searches on the public site can consume account credits. Configure provider usage limits before enabling this option.

Hotels & Stays lists USD nightly estimates from momondo's public city pages. With dates and a configured `SERPAPI_KEY`, it first checks Google Hotels through SerpApi for guest-specific offers. Estimates multiply the published rate by the number of nights and do not confirm availability or occupancy. The booking links pass the selected dates and number of adults to the provider.

All six featured destinations include sample USD budgets and six additional flight and lodging examples in each category. These are illustrative budgets. Use the provider links for current prices, and follow the official travel and disaster alert links for current advisories. Other destinations support maps, provider links, and custom planning.

My Trips uses browser storage for itineraries, reviews, and photos. An itinerary link shares a copy of its stop list with anyone who receives the link. Written reviews can be included in the link. Photos remain on the device.

The home-page slideshow loads destination photos from Wikimedia Commons without an API key. Photo credits and available license information are linked beside the slideshow.

Embedded Google Street View requires a Google Maps API key set as `GOOGLE_MAPS_EMBED_API_KEY` in the server environment (including Vercel project environment variables). Enable Maps Embed API, Maps JavaScript API, and Places API (New), then restrict the browser key to your app's HTTP referrers and those APIs; the key is sent to the browser to load the embedded panorama and search for area names. The featured destinations with curated viewpoints open a random nearby panorama, and visitors can request another view or search for an area within the selected destination. Places API and Maps JavaScript API usage may incur Google Maps Platform charges. Coverage varies by location. Without a key, the app keeps the regular map available and shows a Google Maps link instead.
