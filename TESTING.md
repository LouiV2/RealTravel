# RealTravel deployed test report

[GitHub repository](https://github.com/LouiV2/RealTravel) · [Deployed application](https://real-travel-chi.vercel.app/)

## Test environment

Tests ran against the public Vercel application on December 19, 2026, using application revision [c951d85](https://github.com/LouiV2/RealTravel/tree/c951d85). Each row records an executed case. Counts and provider responses are observations from this run and can change.

- Desktop used Chrome at 1366 × 900 and 1280 × 900. Mobile used Playwright touch profiles for Pixel 7 in Chrome (412 × 839), iPhone 13 in WebKit (390 × 664), and iPhone SE in WebKit (320 × 568). Phone checks included portrait and landscape.
- Browser sessions used isolated storage. Location, permission denial, offline mode, elapsed time for map refresh and clipboard capture were simulated. No physical GPS, calls, purchases or external sharing were tested.
- For the browser suites, install dependencies as described in [README.md](README.md), install Chrome and run `npx playwright-core install webkit`. Leave the test URL overrides unset. Run `npm run test:app`, `npm run test:map`, then `npm run test:map -- --mobile`. Additional targeted browser checks and HTTP requests are described below. The separate local `npm test` run passed 27 tests and is excluded from the deployed cases.
- For negative tests of fixed dropdowns, Playwright attempted to select the nonexistent value `NOT_AN_OPTION` and checked that the prior value remained selected. This tests the user interface. Invalid server parameters were submitted separately. Checkboxes and radio buttons expose only their defined states.

## Regression rerun on December 19, 2026

At [ea70d45](https://github.com/LouiV2/RealTravel/tree/ea70d45), all 57 deployed cases passed again across the browser suites, supplemental UI checks and direct HTTP requests. The 27 local tests also passed. No application changes were needed.

The map and Street View loading errors seen during earlier development did not recur. M07 deliberately attempts a refresh while offline. The saved area remained usable, and manual and automatic refreshes succeeded after reconnection. Rejected invalid inputs likewise count as passes when the response matches the expected result.

## Pages at phone size

Run each row on all three phone profiles. Rotate by exchanging viewport width and height, then restore portrait. Check for horizontal overflow in each orientation.

| ID | Item under test | Steps | Expected result | Actual result |
|---|---|---|---|---|
| P01 | Home and journey `/` | Search for Tokyo, open Plot the Journey, save a stop, reopen My trips and rotate. | Search and itinerary controls remain usable within the screen. | Passed on all profiles. The stop survived reload and the page fit both orientations. |
| P02 | Flights `/flights/` | Open Flights, search LAX to JFK, sort and rotate. | Flight controls and results fit without sideways scrolling. | Passed on all profiles. Published fares appeared and sorted. |
| P03 | Hotels & Stays `/stays/` | Open the default Paris results, change the filter, enter dates and rotate. | Usable rate cards and date fields at each width. | Passed on all profiles. Paris returned 56 estimates before filtering. |
| P04 | Advisories `/advisories/` | Search Japan, replace it with an unknown country and rotate. | Both the result and the error fit the screen. | Passed on all profiles. Japan cleared and the no-match message appeared. |
| P05 | Map `/map/` | Tap Map, save Bangkok or Harrison NJ and rotate twice. | Map resizes to the container and markers remain usable. | Passed on all profiles. Map width matched the container after each rotation. |

## Search, trip planning and advanced features

Use the homepage unless another path is given. Start with empty browser storage. Choose Tokyo and open Plot the Journey for the journey cases. Use a new session for deletion tests.

| ID | Item under test | Steps | Expected result | Actual result |
|---|---|---|---|---|
| H01 | Destination input and spelling suggestions | Submit an empty search. Type Jamiaca, select Jamaica and submit. Then select Tokyo from the cards. | Show an error for blank input, suggest the country, load its photo and switch destinations. | Passed. Blank search showed an error, Jamaica loaded a photo and Tokyo showed prices. |
| H02 | Hero and advisory ticker | With reduced motion enabled, press the hero toggle twice. Toggle the advisory ticker twice. | Both controls respond without navigation. | Passed. Hero showed Pause slideshow after starting. Advisory cards loaded and the toggle accepted both presses. |
| H03 | My trips and local storage | Open and close My trips. Save Tokyo, add Museum visit, reload, open the saved trip, then remove the stop and delete the trip. | Dialog closes, saved data persists until removal and the deleted record disappears. | Passed. Journey saved, Museum visit reappeared, and both the stop and trip could be removed. |
| H04 | Custom stop form | Submit blank and spaces-only stops, then submit Train station twice. | Required field blocks blank input. No empty or duplicate stops are added. | Passed. Blank was invalid, spaces produced zero stops and duplicate submission left one stop. |
| H05 | Share link and review checkbox | Share Museum visit with reviews unchecked. Open the captured link in a new tab. Save a review and share again with Include written reviews checked. Open `/#trip=%7B` separately. | Shared stop displays, opt-in includes the review and malformed data gives an error. | Passed. Shared itinerary displayed Museum visit, the second payload contained one review and the broken link showed a read error. |
| H06 | Review rating and experience | Leave both fields empty, attempt an unsupported rating, then submit four stars with My review and no photo. | Empty fields are invalid, choices are restricted and a valid review saves. | Passed. Rating and text failed validity checks. Unsupported option was unavailable. My review appeared. |
| H07 | Photo upload and scrapbook | With a valid rating and text, try a text file and a 750,001-byte JPEG. Submit five stars and Sample review with `public/travel-backdrop.jpg`. | Reject wrong types and oversized images. Show a valid image. | Passed. Both invalid uploads showed the format and size warning. The saved JPEG decoded in the scrapbook. |
| H08 | Delete trip history | In the isolated session with saved data, open My trips, select Delete trip history and confirm. | Remove browser records and show confirmation. | Passed. The dialog reported that trip history was deleted. |
| H09 | Weather unit | Open Tokyo weather in Fahrenheit, change to Celsius and attempt an unsupported unit. | Forecast changes units and rejects unknown choices. | Passed. Both °F and °C appeared. Invalid selection left the value unchanged. |
| H10 | Currency popup and amount | Open Currency, choose USD on both sides and enter 25.5, then −1, blank and 1000000001. Close the popup. | Equal currencies preserve value. Invalid amounts show guidance without leaving the page. | Passed. USD 25.50 equaled USD 25.50. Each invalid amount prompted for a valid amount. |
| H11 | Currency selectors and swap | With Tokyo selected open Currency, enter 25 and swap. Try unsupported options in From and To. | Destination defaults to JPY, swap reverses the pair and unsupported choices cannot replace valid ones. | Passed. JPY was selected and became the source after swap. Both unsupported choices were rejected. |
| H12 | Street View search | Search Shibuya Crossing, then zzzzinvalidqxy123. | Resolve the landmark and explain when a search cannot be located. | Passed. Street View identified Shibuya Crossing and the unknown query returned a coordinate lookup message. |
| H13 | Things to do category and keyword | Choose Food, try an unsupported category, search ramen, clear it, then search zzzzinvalidqxy123. | Category changes results, invalid selection is blocked and empty results offer alternatives. | Passed. Food returned places, invalid choice left selection unchanged, Clear search worked and the unmatched query displayed No places found. |
| H14 | Contact links and Google Places | Select Food in Tokyo. Inspect website and phone links, then add the first Google place. | Places that supply contact information expose links and can be saved. | Passed. Eight website links and eight phone links were present. A place was added to the itinerary. |
| H15 | Stop gallery and map zoom | Browse photos on the saved Google place, select Next, zoom to a saved stop and restore the overview. | Gallery advances and map reset returns to the overview. | Passed. Counter advanced from 1 of 10 to 2 of 10 and the reset button disappeared after reset. |
| H16 | Journey advisory | Open Tokyo and wait for the advisory panel. | Display guidance and a source link. | Passed. The journey rendered an advisory heading and link. |
| H17 | Curated activities and alternate panorama | Plot Beijing, inspect curated links, add the first stop and press Show another view. | Curated stop appears with trip controls and Street View loads again. | Passed. Two curated links appeared, Forbidden City was saved with directions and photo controls, and a Beijing panorama loaded again. |

## Travel searches

| ID | Item under test | Steps | Expected result | Actual result |
|---|---|---|---|---|
| F01 | Flights origin, destination and swap | Clear each airport separately. Enter JFK and LAX, swap and search one way. Then submit LAX for both airports. | Both fields required. Swap reverses route. Identical airports are rejected. | Passed. Empty fields failed validity checks, LAX–JFK returned fares and identical codes prompted for different airports. |
| F02 | Trip type and dates | Choose round trip. Try departure 2020-01-01, then departure 2030-01-10 with return 2030-01-09. Search 45 and 49 days ahead. | Return activates, invalid dates fail and valid dates lead to round-trip search links. | Passed. Both bad fields were invalid. The valid search showed Round trip and at least two booking links. |
| F03 | Flight sort and slideshow | Start the slideshow until Denver appears, pause, compare flexible fares lowest first then highest first and attempt an unknown sort. | Photo changes, prices sort numerically and unknown option is unavailable. | Passed. Denver appeared, both price orders matched sorted values and invalid selection left the order unchanged. |
| S01 | Stay destination and nightly rates | Open Paris, inspect results, then clear the required destination. | Display rates for the city and reject a blank destination. | Passed. Paris showed 56 Momondo estimates and the empty input was invalid. |
| S02 | Check-in, checkout and guests | Try a past start and equal dates on 2030-01-10. Choose dates 45 and 49 days ahead and three adults. Attempt an unsupported guest count. | Bad dates blocked, four nights and three adults shown, only one to four guests available. | Passed. Both date checks failed as intended. The valid summary matched and the unsupported selection was blocked. |
| S03 | Stay sort, property type, more results and slideshow | Play until Banff appears, pause, reverse the sort, load more, select the first property type and try invalid sort and type values. | Sorted prices, additional cards and filtered results appear. Invalid options preserve selection. | Passed. Banff appeared, both sort orders matched, more cards loaded and the filter returned results. Invalid options were unavailable. |
| A01 | Advisory country lookup | Leave country empty, search Japan, then Invalid country. Search U.K. separately. | Require a country, clear stale guidance on a miss and recognize abbreviations. | Passed. Blank field was invalid, Japan appeared and cleared on no match. U.K. resolved to United Kingdom. |
| A02 | Advisory carousel | With reduced motion enabled, start the slideshow, wait for Banff and pause it. | Photo label advances and playback can be paused. | Passed. Banff, Canada appeared and the control returned to Play slideshow. |

## Saved maps and offline features

| ID | Item under test | Steps | Expected result | Actual result |
|---|---|---|---|---|
| M01 | Map search and storage | Try an empty city, then save Bangkok and Harrison NJ in separate sessions. Reload. | Blank is invalid. Valid areas show Ready offline and persist. | Passed. Bangkok saved 2,180 places and Harrison saved 246. Reload preserved the saved snapshot. |
| M02 | Nearby search and markers | Filter by restaurant and tap a marker. Search zzzznoresults in Harrison and clear the filter. | Matching places and popups appear. No-match state clears when input clears. | Passed. Popup opened, unmatched search prompted to clear and clearing returned 242 nearby results. |
| M03 | Categories and ATM checkbox | Toggle Hide ATMs on and off. Select Transport, go offline, reopen and return to All places. | ATM entries are excluded when hidden and the category persists. | Passed. No ATM entries remained in the filtered set. Transport stayed selected after reopening. |
| M04 | Offline airport lookup | With a saved map offline, enter Tokyo airport in the nearby filter, then clear. | Show airport choices without a network connection. | Passed. Two airport buttons appeared. |
| M05 | Location permissions | Simulate permission denial and type Bangkok airport. In an offline saved area grant simulated location at its center and tap Use my location. | Denial leaves manual lookup usable. Granted coordinates display a position. | Passed. Permission guidance appeared and manual entry worked. The granted case showed the blue dot. |
| M06 | Street labels and directions | Route to a connected stop over 100 m away. Reopen offline, simulate the same origin, zoom in and repeat. | Labels appear and offline steps match online steps. | Passed. Street labels appeared. Identical steps were returned for 236 m in Bangkok and 104 m in Harrison. |
| M07 | Offline failure and refresh | Try refreshing offline, reconnect, refresh manually, then age the isolated saved timestamp by one day and reconnect. | Failure preserves saved data. Both refresh paths update timestamps. | Passed. Original snapshot survived the failed download. Both refresh checks passed. |
| M08 | Library, deletion and migration | Save Tokyo as a second map, switch offline, reload, remove the active map, then move the test copy to the legacy storage format and reload. | Reopen the last map, retain Tokyo after deletion and migrate the legacy copy. | Passed. Active map persisted, Tokyo remained after deletion and reopened after migration. |
| M09 | Category preferences | Save Harrison NJ. Enable and disable Banks, ATMs, Police & public safety, Transport and Airports one at a time. | Filter highlights the active choice and reports matches or an empty state. | Passed. All five buttons activated. Banks returned 5, safety 6 and Transport 39. ATMs and Airports showed no matches in that area. |

## Server routes

Use the deployed application URL above as the base. Send the indicated requests with an HTTP client. Query values containing spaces are URL encoded. For JSON posts set `Content-Type: application/json`. For routes without input parameters, the negative check uses an unsupported HTTP method. The static-file middleware also serves the five pages tested in P01–P05.

| ID | Item under test | Steps | Expected result | Actual result |
|---|---|---|---|---|
| R01 | GET / and static files | GET / and /missing-page, then POST / without a body. | Homepage loads. Missing resource and unsupported method fail. | Passed. 200, 404 and 404 respectively. |
| R02 | GET /api/hello | GET, then POST with no body. | Greeting JSON on GET only. | Passed. 200 with message field, POST 404. |
| R03 | GET /api/config | GET, then POST with no body. | Configuration JSON on GET only. | Passed. 200 with map configuration field, POST 404. No key recorded. |
| R04 | GET /api/advisories | GET, then POST with no body. | Up to 12 latest entries. Unsupported method rejected. | Passed. 200 with 12 entries, POST 404. |
| R05 | GET /api/advisories/countries | Set country to Japan, empty, then NoSuchCountry. | Resolve supported name, reject blank and distinguish unknown country. | Passed. 200 Japan, 400 blank and 404 unknown. |
| R06 | GET /api/advisories/destination | Send destination=Tokyo&country=Japan, then destination= alone. | Return the country advisory and reject empty input. | Passed. 200 Japan and 400 invalid destination. |
| R07 | GET /api/currency/defaults | Send destination=Tokyo&country=Japan, then destination= alone. | Select JPY and reject explicit blank destination. | Passed. 200 with JPY target and 400 for blank. |
| R08 | GET /api/currency/rate | Send from=USD&to=JPY, then from=X&to=JPY. | Return dated rate and reject malformed code. | Passed. 200 with date and 400 for invalid code. |
| R09 | GET /api/weather | Send destination=Tokyo&country=Japan, then destination= alone. | Current conditions and forecast for Tokyo, error for blank. | Passed. 200 with location, current and forecast fields. Blank returned 400. |
| R10 | GET /api/destination-suggestions | Send q=tok, then q= alone. | Up to six results and an error for blank input. | Passed. 200 with six labels and 400 for blank. |
| R11 | POST /api/destination | Send `{"destination":"Tokyo"}`. Repeat with an empty string, 81 letters and `<>`. Finally send only `{` as the body. | Accept Tokyo. Reject missing text, excessive length, invalid characters and malformed JSON. | Passed. Tokyo returned 200. The four invalid requests returned 400, 413, 400 and 400 respectively. |
| R12 | GET /api/map | Send city=Bangkok%20airport, city= alone, then lat=91&lon=0. Also save a city in M01. | Return airport choices and reject empty city or out-of-range coordinates. | Passed. 200 with two airports and 400 for both invalid requests. |
| R13 | GET /api/flights | Send from=LAX&to=JFK&trip=oneway. Repeat with both JFK, trip=bad, then round trip with only depart=2020-01-01. | Offer list for valid route. Reject matching airports, invalid trip type and invalid dates. | Passed. 200 with nine offers. All three invalid requests returned 400. |
| R14 | GET /api/stays | Send destination=Paris&adults=2. Repeat with empty destination, five adults, then Paris with only start=2020-01-01. | Return offers and reject missing city, invalid guest count and incomplete dates. | Passed. 200 with 56 offers. Each invalid request returned 400. |
| R15 | GET /api/map by coordinates | Submit lat=40.7465&lon=-74.1563, then lat=0&lon=190. | Return the requested area and reject invalid longitude. | Passed. 200 with 246 places, then 400. |
| R16 | GET /api/advisories/countries list | Omit the country parameter and compare with an explicitly blank one. | Return suggestions for an omitted parameter and reject a blank search. | Passed. 200 with 230 names, then 400. |
| R17 | GET /api/currency/defaults without a trip | Request region=GB without specifying a destination. Compare with destination= alone. | Allow standalone conversion and reject an explicit empty destination. | Passed. 200 with 153 available currencies, then 400. |
| R18 | Invalid currency, airport and weather values | GET /api/currency/rate?from=USD&to=X. GET /api/flights with trip=oneway and XXX as either airport, using JFK as the other. GET /api/weather with 81 x characters as destination. | Bad codes fail validation and the oversized destination is rejected. | Passed. Invalid target and both airport cases returned 400. Oversized weather input returned 413. |
