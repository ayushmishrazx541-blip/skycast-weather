# SkyCast

A premium, cinematic weather dashboard built with semantic HTML5, modern CSS3 and vanilla JavaScript. SkyCast combines live Open-Meteo forecasts with condition-matched photography in a pure-black, high-end interface.

> Weather is loaded from Open-Meteo at runtime. There are no hardcoded temperatures, conditions, hourly values or 7-day values in the application.

---

## Project description

SkyCast delivers a focused weather experience: search for any city, pick a suggestion from the dropdown, or use your current location, and the dashboard updates with real forecast data. The interface keeps the visual language consistent — near-black surfaces, white typography, a single electric-blue accent, subtle borders, soft shadows and gentle motion — while the hero backdrop changes to match the current WMO weather code.

The app has no build step, no framework, no API key and no paid services. It is designed to work from a simple static server.

---

## Main features

- **City search** with debounced Open-Meteo Geocoding suggestions, city / region / country labels, keyboard navigation, highlighted active suggestion, clear button and a helpful no-results message.
- **Current location** detection via `navigator.geolocation`, requested only when the user clicks the location button. Optional reverse geocoding supplies a location name; weather still works if that lookup fails.
- **Live current conditions**: temperature, apparent temperature, humidity, wind speed, current UV index and WMO weather code.
- **Next 24 hours** with readable local-time labels, weather icons, temperatures, rain probability and a highlighted current hour; horizontally scrollable with drag and arrow-key support.
- **7-day forecast** with weekday labels, weather condition, icon, minimum / maximum temperatures and a highlighted today row.
- **Six metric cards**: Humidity, Wind speed, Feels like, UV index, Sunrise and Sunset.
- **Temperature units**: °C / °F toggle with correct conversion across current, hourly, weekly and feels-like values. Wind is clearly labelled `km/h` or `mph`. The selected unit is saved in `localStorage`; changing units never triggers an API request.
- **Cinematic imagery**: six local landscape photographs mapped to WMO codes — sunny, partly cloudy, cloudy, rain, thunderstorm and snow — with a dark gradient overlay, preloaded crossfades and an SVG fallback.
- **Loading and error states**: visible status banner, retry action, friendly network / timeout / invalid-response messages and graceful handling of denied or unavailable geolocation.
- **Responsive design** for desktop, laptop, tablet, Android phones and small screens, with no horizontal page overflow and touch-friendly controls.
- **Accessibility-conscious UI**: semantic landmarks, combobox/listbox search pattern, visible focus states, `aria-live` status messages, labelled controls and reduced-motion support.

---

## Technology stack

| Layer | Technology |
| --- | --- |
| Structure | Semantic HTML5 |
| Styling | Modern CSS3 (custom properties, grid, flexbox, clamp, backdrop-filter, media queries) |
| Logic | Vanilla JavaScript (ES2018+, `async` / `await`, `fetch`, modules via script order) |
| Fonts | Inter via Google Fonts, with system fallbacks |
| Weather data | Open-Meteo Forecast API + Geocoding API |
| Reverse geocoding | BigDataCloud free reverse-geocode client (optional, used only after location permission) |
| Images | Local Pexels photographs + local SVG fallback |
| Tooling | None — no bundler, framework or package manager required |

---

## Project folder structure

```text
skycast-wheather/
├── index.html                  # Semantic UI, SVG icon sprite and DOM hooks
├── style.css                   # Design system, layout, responsive rules and motion
├── api.js                      # Reusable Open-Meteo / geocoding / reverse-geocoding helpers
├── script.js                   # State, rendering, search, geolocation and interactions
├── README.md                   # This document
├── LICENSE                     # MIT license for the application code
├── .gitignore                  # Repository hygiene
├── assets/
│   ├── weather-sunny.jpg
│   ├── weather-partly-cloudy.jpg
│   ├── weather-cloudy.jpg
│   ├── weather-rainy.jpg
│   ├── weather-storm.jpg
│   └── weather-snowy.jpg
└── icons/
    ├── weather-fallback.svg    # Shown if a photograph cannot be loaded
    └── favicon.svg             # Browser tab icon
```

---

## API information and attribution

SkyCast uses free, no-key endpoints:

- **Geocoding:** `https://geocoding-api.open-meteo.com/v1/search`
- **Forecast:** `https://api.open-meteo.com/v1/forecast`
- **Reverse geocoding (optional):** `https://api.bigdatacloud.net/data/reverse-geocode-client`

Forecast requests use `timezone=auto`, a 7-day forecast window, current conditions, hourly temperature / weather code / precipitation probability and daily temperature / weather code / sunrise / sunset / UV values.

Weather and geocoding data are provided by [Open-Meteo](https://open-meteo.com/). Reverse geocoding, when available, is provided by [BigDataCloud](https://www.bigdatacloud.com/). Photographs are from [Pexels](https://www.pexels.com/) under the Pexels Free License. See the photo credits below.

Open-Meteo is free for non-commercial use and requires attribution, which is displayed in the footer.

---

## Installation

No installation is required.

1. Download or clone this repository.
2. Keep `index.html`, `style.css`, `api.js`, `script.js`, `assets/` and `icons/` together.
3. Use a modern browser with `fetch`, `AbortController` and `localStorage` support.

Optional: if you want to run the repository under its intended name, rename the folder to `skycast-weather`. The files themselves live at the repository root.

---

## How to run locally

Because the app uses `fetch` and browser geolocation, a local static server is recommended. `localhost` is treated as a secure context, so location permission prompts work there.

### Python

```bash
python -m http.server 8000
```

Then open <http://localhost:8000>.

### Node.js

```bash
npx serve .
```

Then open the URL shown in the terminal.

Opening `index.html` directly may work for the API calls in some browsers, but geolocation is usually blocked on `file://`. Use a local server for the full experience. An internet connection is required for live weather and fonts; the weather photographs and fallback image are local.

---

## Screenshots

Add real captures to a `docs/screenshots/` folder when ready, then replace the placeholders below.

| View | Placeholder |
| --- | --- |
| Desktop dashboard | `Screenshot placeholder — desktop hero, hourly strip, 7-day forecast and metrics` |
| Tablet layout | `Screenshot placeholder — stacked forecast sections and two-column metrics` |
| Mobile layout | `Screenshot placeholder — compact header, scrollable hourly cards and single-column metrics` |
| City search | `Screenshot placeholder — open suggestion dropdown with keyboard highlight` |
| Error state | `Screenshot placeholder — friendly network error with retry action` |

---

## Future improvements

- Add hourly precipitation radar or a minute-by-minute precipitation strip.
- Add air-quality and pollen data using additional Open-Meteo APIs.
- Add weather alerts where regional providers expose them.
- Offer a user-selectable wind-speed unit and decimal-place preference.
- Cache the last successful forecast for offline viewing with a clear “last updated” label.
- Add automated browser tests for search, geolocation permission states and unit persistence.
- Run a formal screen-reader and color-contrast audit across all breakpoints.

---

## License

The application code is released under the [MIT License](LICENSE).

Third-party materials remain under their own licenses:

- Weather and geocoding data: Open-Meteo, non-commercial use with attribution.
- Reverse geocoding: BigDataCloud free client endpoint.
- Photography: Pexels Free License.

### Photo credits

All hero photographs are sourced from Pexels under the Pexels Free License. Individual photographer and source details are available on Pexels for each image; attribution is not required by that license, but the source is credited here.

| Scene | Source |
| --- | --- |
| Sunny | Pexels Free License |
| Partly cloudy | Pexels Free License |
| Cloudy | Pexels Free License |
| Rain | Pexels Free License |
| Thunderstorm | Pexels Free License |
| Snow | Pexels Free License |
