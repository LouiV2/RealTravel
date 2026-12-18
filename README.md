# RealTravel

RealTravel is a destination field guide and itinerary planner built with HTML, CSS, JavaScript, and Express.

## Run locally

Use Node.js 22, then run:

```sh
npm ci
npm start
```

Open http://localhost:3000. Run `npm test` for the HTTP integration tests.

## Check the saved map

Run `npm run test:map` with Google Chrome installed and an internet connection. It checks the live site by default. Set `MAP_TEST_URL` to `http://localhost:3000` to test a running local server instead. The checks use isolated browser sessions, simulated coordinates, and live map data for Bangkok and Harrison, NJ. They simulate a day passing by changing the test copy's timestamp.

For mobile emulation, install WebKit with `npx playwright-core install webkit`, then run `npm run test:map -- --mobile`. The test taps through the homepage and map using Pixel 7, iPhone 13 and iPhone SE profiles in Chrome and WebKit. It checks portrait and landscape layouts, saved maps and offline use. GPS and network changes are simulated.

## Deploy to Vercel

Import `LouiV2/RealTravel` in Vercel with the Express framework preset and `main` as the production branch. Keep Git integration enabled for production deploys on main pushes and preview deploys for other branches. Ensure the production deployment is publicly accessible in Deployment Protection settings.

## Data and privacy

Featured destinations include illustrative USD budgets. The flight and stay cards also link to providers and let visitors compare prices they enter during a search. These entries stay on the page and clear when the search changes.

For automatic comparisons, set the server environment variable `SERPAPI_KEY` in Vercel and redeploy. Each comparison sends the dates and airport codes or destination to SerpApi for Google Flights or Google Hotels results. Results show round-trip economy prices by airline combination or nightly prices by property for one adult. The public search endpoints can consume provider credits. Configure usage limits for your plan before enabling them. Successful searches are cached for ten minutes per server instance. Verify taxes, fees, availability and final prices on the booking site.

My Trips uses browser storage for itineraries, reviews, and photos. An itinerary link shares a copy of its stop list with anyone who receives the link. Written reviews can be included in the link. Photos remain on the device.

The home-page slideshow loads destination photos from Wikimedia Commons without an API key. Photo credits and available license information are linked beside the slideshow.

Embedded Google Street View requires a Google Maps API key set as `GOOGLE_MAPS_EMBED_API_KEY` in the server environment (including Vercel project environment variables). Enable Maps Embed API, Maps JavaScript API, and Places API (New), then restrict the browser key to your app's HTTP referrers and those APIs; the key is sent to the browser to load the embedded panorama and search for area names. The featured destinations with curated viewpoints open a random nearby panorama, and visitors can request another view or search for an area within the selected destination. Places API and Maps JavaScript API usage may incur Google Maps Platform charges. Coverage varies by location. Without a key, the app keeps the regular map available and shows a Google Maps link instead.
