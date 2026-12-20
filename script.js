/* ============================================================
   SkyCast — application UI
   Live Open-Meteo data, searchable cities, geolocation, units and
   condition-matched cinematic backdrops. No hardcoded weather.
   ============================================================ */

(function () {
  "use strict";

  const DEFAULT_CITY = "New York";
  const FALLBACK_IMAGE = "icons/weather-fallback.svg";
  const UNIT_KEY = "skycast.unit";
  const CITY_KEY = "skycast.city";
  const FORECAST_TTL_MS = 5 * 60 * 1000;
  const SUGGESTION_TTL_MS = 10 * 60 * 1000;

  const ICON = {
    sunny: "icon-sun",
    "partly-cloudy": "icon-partly-cloudy",
    cloudy: "icon-cloud",
    rainy: "icon-rain",
    snowy: "icon-snow",
    storm: "icon-storm",
  };

  const BACKDROPS = {
    sunny: {
      label: "Sunny",
      image: "assets/weather-sunny.jpg",
      alt: "Cinematic landscape under clear sunny skies",
    },
    "partly-cloudy": {
      label: "Partly cloudy",
      image: "assets/weather-partly-cloudy.jpg",
      alt: "Cinematic landscape beneath a partly cloudy sky",
    },
    cloudy: {
      label: "Cloudy",
      image: "assets/weather-cloudy.jpg",
      alt: "Cinematic landscape beneath dense grey clouds",
    },
    rainy: {
      label: "Rain",
      image: "assets/weather-rainy.jpg",
      alt: "Cinematic city scene in rainfall",
    },
    storm: {
      label: "Thunderstorm",
      image: "assets/weather-storm.jpg",
      alt: "Cinematic landscape beneath a thunderstorm",
    },
    snowy: {
      label: "Snow",
      image: "assets/weather-snowy.jpg",
      alt: "Cinematic snow-covered landscape",
    },
  };

  /* WMO weather codes documented by Open-Meteo. */
  const CONDITIONS = {
    0: ["sunny", "Clear sky", "Clear skies and bright conditions."],
    1: ["partly-cloudy", "Mainly clear", "Mostly clear with plenty of sunshine."],
    2: ["partly-cloudy", "Partly cloudy", "A mix of sunshine and clouds."],
    3: ["cloudy", "Overcast", "A thick layer of cloud cover."],
    45: ["cloudy", "Fog", "Reduced visibility in foggy conditions."],
    48: ["cloudy", "Depositing rime fog", "Icy fog with reduced visibility."],
    51: ["rainy", "Light drizzle", "A light, steady drizzle."],
    53: ["rainy", "Moderate drizzle", "Steady drizzle around the area."],
    55: ["rainy", "Dense drizzle", "Heavy drizzle and damp conditions."],
    56: ["rainy", "Light freezing drizzle", "Freezing drizzle; surfaces may be icy."],
    57: ["rainy", "Dense freezing drizzle", "Freezing drizzle and icy surfaces."],
    61: ["rainy", "Slight rain", "Light rain passing through."],
    63: ["rainy", "Moderate rain", "Steady, moderate rain."],
    65: ["rainy", "Heavy rain", "Heavy rainfall expected."],
    66: ["rainy", "Light freezing rain", "Freezing rain; take care outdoors."],
    67: ["rainy", "Heavy freezing rain", "Heavy freezing rain and icy surfaces."],
    71: ["snowy", "Slight snowfall", "Light snowfall."],
    73: ["snowy", "Moderate snowfall", "Steady snowfall."],
    75: ["snowy", "Heavy snowfall", "Heavy snowfall."],
    77: ["snowy", "Snow grains", "Fine snow grains in the air."],
    80: ["rainy", "Slight rain showers", "Passing light showers."],
    81: ["rainy", "Moderate rain showers", "Moderate showers."],
    82: ["rainy", "Violent rain showers", "Heavy, intense showers."],
    85: ["snowy", "Slight snow showers", "Light snow showers."],
    86: ["snowy", "Heavy snow showers", "Heavy snow showers."],
    95: ["storm", "Thunderstorm", "Thunderstorms in the area."],
    96: ["storm", "Thunderstorm with hail", "Thunderstorms with hail."],
    97: ["storm", "Heavy thunderstorm", "Severe thunderstorms."],
    99: ["storm", "Thunderstorm with heavy hail", "Thunderstorms with heavy hail."],
  };

  const UNKNOWN_CONDITION = {
    scene: "cloudy",
    label: "Conditions unavailable",
    note: "Condition details are unavailable right now.",
  };

  const state = {
    unit: "celsius",
    city: DEFAULT_CITY,
    weather: null,
    backdrop: "cloudy",
    preview: null,
    requestId: 0,
    controller: null,
    retryAction: null,
    lastRequested: DEFAULT_CITY,

    suggestions: [],
    activeSuggestion: -1,
    suggestionRequestId: 0,
    suggestionController: null,
    suggestionTimer: null,
    suggestionCache: new Map(),
    forecastCache: new Map(),
  };

  const dom = {
    main: document.querySelector("#overview"),
    form: document.querySelector("#search-form"),
    searchInput: document.querySelector("#city-search"),
    searchClear: document.querySelector("#search-clear"),
    suggestions: document.querySelector("#search-suggestions"),
    locationBtn: document.querySelector("#location-btn"),
    unitButtons: document.querySelectorAll(".unit-toggle__btn"),
    sceneButtons: document.querySelectorAll(".scene-switcher__btn"),
    navLinks: document.querySelectorAll(".main-nav__link"),
    status: document.querySelector("#weather-status"),
    statusText: document.querySelector("#weather-status-text"),
    statusRetry: document.querySelector("#weather-status-retry"),
    heroImage: document.querySelector("#hero-image"),
    heroMedia: document.querySelector(".hero__media"),
    location: document.querySelector("[data-location] span"),
    datetime: document.querySelector(".hero__datetime time"),
    eyebrow: document.querySelector("[data-eyebrow]"),
    heroTemp: document.querySelector("[data-hero-temp]"),
    condition: document.querySelector("[data-condition]"),
    note: document.querySelector("[data-note]"),
    high: document.querySelector("[data-high]"),
    low: document.querySelector("[data-low]"),
    feels: document.querySelector("[data-feels]"),
    previewBanner: document.querySelector("[data-preview-banner]"),
    previewLabel: document.querySelector("[data-preview-label]"),
    previewReset: document.querySelector("[data-preview-reset]"),
    hourlyTrack: document.querySelector("#hourly-track"),
    weeklyList: document.querySelector("#weekly-list"),
    metrics: document.querySelectorAll("[data-metric]"),
    toast: document.querySelector("#toast"),
  };

  const weekdayLong = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" });
  const weekdayShort = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "UTC" });
  const monthShort = new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" });

  /* ---------- Small helpers ---------- */
  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[char]);
  }

  function isFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value);
  }

  function iconSvg(scene, className) {
    return '<svg class="' + className + '" aria-hidden="true"><use href="#' + (ICON[scene] || ICON.cloudy) + '"></use></svg>';
  }

  function conditionFor(code) {
    if (!isFiniteNumber(code)) return UNKNOWN_CONDITION;
    const entry = CONDITIONS[Math.round(code)];
    if (!entry) return UNKNOWN_CONDITION;
    return { scene: entry[0], label: entry[1], note: entry[2] };
  }

  function tempValue(celsius) {
    if (!isFiniteNumber(celsius)) return null;
    return state.unit === "celsius"
      ? Math.round(celsius)
      : Math.round(celsius * 9 / 5 + 32);
  }

  function tempText(celsius) {
    const value = tempValue(celsius);
    return value === null ? "—" : value + "°";
  }

  function windDisplay(kmh) {
    if (!isFiniteNumber(kmh)) return { value: "—", unit: "", foot: "Wind speed unavailable" };
    if (state.unit === "fahrenheit") {
      return { value: Math.round(kmh * 0.621371), unit: "mph", foot: "Wind at 10 m" };
    }
    return { value: Math.round(kmh), unit: "km/h", foot: "Wind at 10 m" };
  }

  function uvInfo(uv) {
    if (!isFiniteNumber(uv)) return { label: "—", note: "UV index unavailable" };
    if (uv < 3) return { label: "Low", note: "Low exposure" };
    if (uv < 6) return { label: "Moderate", note: "Use sun protection" };
    if (uv < 8) return { label: "High", note: "Limit midday sun" };
    if (uv < 11) return { label: "Very high", note: "Protect skin and eyes" };
    return { label: "Extreme", note: "Avoid prolonged sun exposure" };
  }

  function parseIso(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(typeof value === "string" ? value : "");
    if (!match) return null;
    return {
      year: Number(match[1]),
      month: Number(match[2]),
      day: Number(match[3]),
      hour: match[4] === undefined ? null : Number(match[4]),
      minute: match[5] === undefined ? null : Number(match[5]),
    };
  }

  function formatClock(value) {
    const parts = parseIso(value);
    if (!parts || parts.hour === null || parts.minute === null) return "—";
    return String(parts.hour).padStart(2, "0") + ":" + String(parts.minute).padStart(2, "0");
  }

  function formatLongDate(value) {
    const parts = parseIso(value);
    if (!parts) return "—";
    const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
    const weekday = weekdayLong.format(date);
    const month = monthShort.format(date);
    const time = parts.hour === null ? "" : " · " + formatClock(value);
    return weekday + ", " + parts.day + " " + month + time;
  }

  function formatDay(value, index) {
    if (index === 0) return "Today";
    const parts = parseIso(value);
    if (!parts) return "—";
    return weekdayShort.format(new Date(Date.UTC(parts.year, parts.month - 1, parts.day)));
  }

  function locationName(location) {
    if (!location) return state.city || "—";
    const admin = location.admin1 && location.admin1 !== location.name ? location.admin1 : "";
    return [location.name, admin, location.country].filter(Boolean).join(", ") || state.city || "—";
  }

  function forecastKey(location) {
    return location.latitude.toFixed(3) + "," + location.longitude.toFixed(3);
  }

  function cachedForecast(location) {
    const entry = state.forecastCache.get(forecastKey(location));
    if (!entry) return null;
    if (Date.now() - entry.time > FORECAST_TTL_MS) {
      state.forecastCache.delete(forecastKey(location));
      return null;
    }
    return entry.forecast;
  }

  function showToast(message) {
    window.clearTimeout(showToast.timer);
    dom.toast.textContent = message;
    dom.toast.hidden = false;
    requestAnimationFrame(() => dom.toast.classList.add("is-visible"));
    showToast.timer = window.setTimeout(() => {
      dom.toast.classList.remove("is-visible");
      window.setTimeout(() => { dom.toast.hidden = true; }, 250);
    }, 3600);
  }

  function friendlyMessage(error, target) {
    const code = error && error.code;
    const place = target ? '"' + target + '"' : "that city";
    switch (code) {
      case "not-found":
        return "We couldn't find " + place + ". Try a nearby city or include the country.";
      case "network":
        return "We couldn't reach Open-Meteo. Check your connection and try again.";
      case "timeout":
        return "Open-Meteo took too long to respond. Please try again.";
      case "invalid":
        return "Open-Meteo returned incomplete weather data. Please try again.";
      case "http":
        return "The weather service is unavailable right now. Please try again.";
      case "input":
        return "Enter a valid city name or enable location access.";
      default:
        return "We couldn't load the weather right now. Please try again.";
    }
  }

  /* ---------- Loading + error status ---------- */
  function setStatus(type, message, showRetry) {
    dom.status.hidden = false;
    dom.status.classList.toggle("weather-status--error", type === "error");
    dom.statusText.textContent = message;
    dom.statusRetry.hidden = !showRetry;
    const loading = type === "loading";
    dom.main.setAttribute("aria-busy", String(loading));
    document.body.classList.toggle("is-loading", loading);
  }

  function clearStatus() {
    dom.status.hidden = true;
    dom.status.classList.remove("weather-status--error");
    dom.statusRetry.hidden = true;
    dom.main.setAttribute("aria-busy", "false");
    document.body.classList.remove("is-loading");
    state.retryAction = null;
  }

  function beginRequest(message) {
    const requestId = ++state.requestId;
    if (state.controller) state.controller.abort();
    state.controller = new AbortController();
    setStatus("loading", message);
    return requestId;
  }

  function isStale(requestId) {
    return requestId !== state.requestId;
  }

  function handleRequestError(error, requestId, target, retryAction) {
    if (isStale(requestId) || (error && error.code === "aborted")) return;
    state.retryAction = retryAction;
    setStatus("error", friendlyMessage(error, target), true);
    if (!state.weather) renderEmpty();
  }

  /* ---------- Renderers ---------- */
  function setMetric(key, html, footText) {
    const node = document.querySelector('[data-metric="' + key + '"]');
    if (!node) return;
    node.innerHTML = html;
    if (!footText) return;
    const foot = node.closest(".metric-card").querySelector(".metric-card__foot");
    if (foot) foot.textContent = footText;
  }

  function renderEmpty() {
    dom.location.textContent = state.city || "—";
    dom.datetime.textContent = "—";
    dom.datetime.removeAttribute("datetime");
    dom.eyebrow.textContent = "Current conditions";
    dom.heroTemp.textContent = "—";
    dom.condition.innerHTML = "<span>Weather unavailable</span>";
    dom.note.textContent = "Search for a city or use your location to load live conditions.";
    dom.high.textContent = "—";
    dom.low.textContent = "—";
    dom.feels.textContent = "—";
    dom.previewBanner.hidden = true;
    dom.hourlyTrack.innerHTML = '<p class="empty-state">Live hourly data will appear here.</p>';
    dom.weeklyList.innerHTML = '<p class="empty-state">Live 7-day data will appear here.</p>';
    setMetric("humidity", "—", "Current relative humidity");
    setMetric("wind", "—", "Wind at 10 m");
    setMetric("feels", "—", "Apparent temperature");
    setMetric("uv", "—", "Current UV exposure");
    setMetric("sunrise", "—", "Morning light");
    setMetric("sunset", "—", "Evening light");
    updateSceneButtons(null);
  }

  function renderHero() {
    if (!state.weather) {
      renderEmpty();
      return;
    }

    const weather = state.weather;
    const current = weather.current;
    const condition = conditionFor(current.weatherCode);
    const today = weather.daily[0] || {};

    dom.location.textContent = locationName(weather.location);
    dom.datetime.textContent = formatLongDate(current.time);
    dom.datetime.dateTime = current.time;
    dom.eyebrow.textContent = state.preview ? "Backdrop preview" : "Current conditions";
    const heroTemp = tempValue(current.temperatureC);
    dom.heroTemp.innerHTML = heroTemp === null ? "—" : heroTemp + "<span>°</span>";
    dom.condition.innerHTML = iconSvg(condition.scene, "icon icon--lg") + "<span>" + escapeHtml(condition.label) + "</span>";
    dom.note.textContent = condition.note;
    dom.high.textContent = tempText(today.temperatureMaxC);
    dom.low.textContent = tempText(today.temperatureMinC);
    dom.feels.textContent = tempText(current.apparentTemperatureC);

    dom.previewBanner.hidden = !state.preview;
    if (state.preview) {
      dom.previewLabel.textContent = "Viewing " + BACKDROPS[state.preview].label.toLowerCase() + " photo · live weather unchanged";
    }

    updateSceneButtons(state.preview || state.backdrop);
  }

  function renderHourly() {
    if (!state.weather) {
      dom.hourlyTrack.innerHTML = '<p class="empty-state">Live hourly data will appear here.</p>';
      return;
    }

    const weather = state.weather;
    const currentHour = weather.current.time ? weather.current.time.slice(0, 13) + ":00" : "";
    let start = weather.hourly.findIndex((hour) => hour.time >= currentHour);
    if (start < 0) start = 0;
    const hours = weather.hourly.slice(start, start + 24);

    dom.hourlyTrack.innerHTML = hours.map((hour, index) => {
      const condition = conditionFor(hour.weatherCode);
      const now = index === 0;
      const pop = isFiniteNumber(hour.precipitationProbability)
        ? Math.round(hour.precipitationProbability) + "% rain"
        : "—";
      const time = now ? "Now" : formatClock(hour.time);
      return (
        '<article class="hourly-card' + (now ? " hourly-card--now" : "") + '"' + (now ? ' aria-current="true"' : "") + '>' +
          '<p class="hourly-card__time">' + escapeHtml(time) + "</p>" +
          iconSvg(condition.scene, "icon hourly-card__icon") +
          '<p class="hourly-card__temp">' + tempText(hour.temperatureC) + "</p>" +
          '<p class="hourly-card__pop">' + escapeHtml(pop) + "</p>" +
        "</article>"
      );
    }).join("");
  }

  function renderWeekly() {
    if (!state.weather) {
      dom.weeklyList.innerHTML = '<p class="empty-state">Live 7-day data will appear here.</p>';
      return;
    }

    const days = state.weather.daily.slice(0, 7);
    const lows = days.map((day) => day.temperatureMinC).filter(isFiniteNumber);
    const highs = days.map((day) => day.temperatureMaxC).filter(isFiniteNumber);
    const lowest = lows.length ? Math.min.apply(null, lows) : null;
    const highest = highs.length ? Math.max.apply(null, highs) : null;
    const range = lowest !== null && highest !== null && highest > lowest ? highest - lowest : 1;

    dom.weeklyList.innerHTML = days.map((day, index) => {
      const condition = conditionFor(day.weatherCode);
      let barStart = 0;
      let barEnd = 100;
      if (isFiniteNumber(day.temperatureMinC) && isFiniteNumber(day.temperatureMaxC) && lowest !== null) {
        barStart = Math.max(0, Math.min(100, ((day.temperatureMinC - lowest) / range) * 100));
        barEnd = Math.max(0, Math.min(100, 100 - ((day.temperatureMaxC - lowest) / range) * 100));
      }
      return (
        '<article class="weekly-row' + (index === 0 ? " weekly-row--today" : "") + '"' +
          ' style="--bar-start:' + barStart.toFixed(1) + "%;--bar-end:" + barEnd.toFixed(1) + '%">' +
          '<p class="weekly-row__day">' + escapeHtml(formatDay(day.time, index)) + "</p>" +
          iconSvg(condition.scene, "icon weekly-row__icon") +
          '<p class="weekly-row__condition">' + escapeHtml(condition.label) + "</p>" +
          '<div class="weekly-row__temps">' +
            '<span class="weekly-row__min">' + tempText(day.temperatureMinC) + "</span>" +
            '<span class="weekly-row__bar" aria-hidden="true"></span>' +
            '<span class="weekly-row__max">' + tempText(day.temperatureMaxC) + "</span>" +
          "</div>" +
        "</article>"
      );
    }).join("");
  }

  function renderMetrics() {
    if (!state.weather) {
      renderEmpty();
      return;
    }

    const current = state.weather.current;
    const today = state.weather.daily[0] || {};
    const wind = windDisplay(current.windSpeedKmh);
    const uv = uvInfo(current.uvIndex);

    setMetric(
      "humidity",
      isFiniteNumber(current.humidity) ? Math.round(current.humidity) + "%" : "—",
      "Current relative humidity"
    );
    setMetric(
      "wind",
      escapeHtml(String(wind.value)) + (wind.unit ? ' <span>' + wind.unit + "</span>" : ""),
      wind.foot
    );
    setMetric("feels", tempText(current.apparentTemperatureC), "Apparent temperature");
    setMetric(
      "uv",
      escapeHtml(String(uv.label)) + (isFiniteNumber(current.uvIndex) ? ' <span>' + Math.round(current.uvIndex) + "</span>" : ""),
      uv.note
    );
    setMetric("sunrise", escapeHtml(formatClock(today.sunrise)), "Morning light");
    setMetric("sunset", escapeHtml(formatClock(today.sunset)), "Evening light");
  }

  function renderAll() {
    if (!state.weather) {
      renderEmpty();
      return;
    }
    renderHero();
    renderHourly();
    renderWeekly();
    renderMetrics();
  }

  /* ---------- Backdrop handling ---------- */
  function updateSceneButtons(activeScene) {
    dom.sceneButtons.forEach((button) => {
      const active = button.dataset.scene === activeScene;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
  }

  function applyHeroImage(sceneName) {
    const next = BACKDROPS[sceneName] || BACKDROPS.cloudy;
    const img = dom.heroImage;

    if (img.dataset.scene === sceneName && img.classList.contains("is-loaded")) {
      img.alt = next.alt;
      return;
    }

    const preloader = new Image();
    img.dataset.pendingScene = sceneName;
    img.dataset.fallbackApplied = "false";
    img.classList.add("is-changing");
    dom.heroMedia.classList.remove("hero__media--fallback");

    function commit() {
      if (img.dataset.pendingScene !== sceneName) return;
      img.classList.remove("is-loaded", "is-fallback", "is-changing");
      img.src = next.image;
      img.dataset.scene = sceneName;
      img.alt = next.alt;
      img.classList.add("is-loaded");
    }

    function fail() {
      if (img.dataset.pendingScene !== sceneName) return;
      img.dataset.fallbackApplied = "true";
      img.classList.remove("is-loaded", "is-changing");
      img.classList.add("is-fallback");
      img.src = FALLBACK_IMAGE;
      img.alt = "Weather image unavailable";
    }

    preloader.onload = commit;
    preloader.onerror = fail;
    preloader.src = next.image;
    if (preloader.complete && preloader.naturalWidth > 0) commit();
  }

  function previewScene(name) {
    if (!BACKDROPS[name]) return;
    state.preview = name;
    updateSceneButtons(name);
    applyHeroImage(name);
    renderHero();
  }

  function resetPreview() {
    state.preview = null;
    const scene = state.weather ? state.backdrop : "cloudy";
    updateSceneButtons(scene);
    applyHeroImage(scene);
    renderHero();
  }

  /* ---------- Weather loading ---------- */
  async function applyForecast(location, requestId, options) {
    const settings = options || {};
    let forecast = settings.force ? null : cachedForecast(location);

    if (!forecast) {
      forecast = await SkyCastAPI.getForecast(location, { signal: state.controller.signal });
      state.forecastCache.set(forecastKey(location), { forecast: forecast, time: Date.now() });
      if (state.forecastCache.size > 20) {
        state.forecastCache.delete(state.forecastCache.keys().next().value);
      }
    }

    if (isStale(requestId)) return;

    state.weather = forecast;
    state.city = settings.displayName || locationName(location);
    state.backdrop = conditionFor(forecast.current.weatherCode).scene;
    state.preview = null;
    if (settings.persist !== false) {
      try { localStorage.setItem(CITY_KEY, state.city); } catch (_) { /* storage unavailable */ }
    }

    clearStatus();
    applyHeroImage(state.backdrop);
    renderAll();
  }

  async function loadWeatherForCity(city, options) {
    const name = typeof city === "string" ? city.trim() : "";
    if (!name) {
      showToast("Enter a city name to search.");
      dom.searchInput.focus();
      return;
    }

    const settings = options || {};
    state.lastRequested = name;
    const requestId = beginRequest("Loading live weather for " + name + "…");

    try {
      const location = await SkyCastAPI.geocodeCity(name, { signal: state.controller.signal });
      await applyForecast(location, requestId, {
        displayName: locationName(location),
        persist: settings.persist !== false,
        force: settings.force,
      });
    } catch (error) {
      handleRequestError(error, requestId, name, () => loadWeatherForCity(name, { force: true }));
    } finally {
      if (!isStale(requestId)) state.controller = null;
    }
  }

  async function loadWeatherForLocation(location, options) {
    const settings = options || {};
    const label = settings.displayName || locationName(location);
    state.lastRequested = label;
    const requestId = beginRequest("Loading live weather for " + label + "…");

    try {
      await applyForecast(location, requestId, settings);
    } catch (error) {
      handleRequestError(error, requestId, label, () => loadWeatherForLocation(location, Object.assign({}, settings, { force: true })));
    } finally {
      if (!isStale(requestId)) state.controller = null;
    }
  }

  function resetLocationButton() {
    dom.locationBtn.classList.remove("is-loading");
    dom.locationBtn.disabled = false;
  }

  function detectLocation() {
    if (!navigator.geolocation) {
      showToast("Location services aren't available in this browser. Search for a city instead.");
      return;
    }

    const requestId = beginRequest("Detecting your location…");
    state.retryAction = detectLocation;
    dom.locationBtn.classList.add("is-loading");
    dom.locationBtn.disabled = true;

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        if (isStale(requestId)) return;
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;

        let location = {
          name: "Current location",
          admin1: "",
          country: "",
          countryCode: "",
          timezone: "",
          latitude: latitude,
          longitude: longitude,
          source: "geolocation",
        };

        try {
          location = await SkyCastAPI.reverseGeocode(latitude, longitude, {
            signal: state.controller.signal,
          });
        } catch (_) {
          /* Reverse lookup is optional; coordinates still produce live weather. */
        }

        if (isStale(requestId)) return;

        try {
          await applyForecast(location, requestId, {
            displayName: locationName(location),
            persist: false,
            source: "geolocation",
          });
          dom.locationBtn.classList.add("is-active");
        } catch (error) {
          handleRequestError(error, requestId, "your location", detectLocation);
        } finally {
          resetLocationButton();
          if (!isStale(requestId)) state.controller = null;
        }
      },
      (error) => {
        if (isStale(requestId)) return;
        resetLocationButton();
        state.controller = null;
        state.retryAction = detectLocation;
        const messages = {
          1: "Location permission was denied. You can still search for a city.",
          2: "Your location isn't available right now. Try searching for a city.",
          3: "Location detection timed out. Please try again.",
        };
        setStatus("error", messages[error.code] || "We couldn't detect your location. Try searching for a city.", true);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }

  /* ---------- Search suggestions ---------- */
  function updateClearButton() {
    dom.searchClear.hidden = dom.searchInput.value.trim() === "";
  }

  function hideSuggestions() {
    dom.suggestions.hidden = true;
    dom.searchInput.setAttribute("aria-expanded", "false");
    state.activeSuggestion = -1;
    state.suggestions = [];
  }

  function showSuggestions(markup) {
    dom.suggestions.innerHTML = markup;
    dom.suggestions.hidden = false;
    dom.searchInput.setAttribute("aria-expanded", "true");
  }

  function suggestionMessage(message, isError) {
    return '<p class="search-suggestions__msg' + (isError ? " search-suggestions__error" : "") + '">' + escapeHtml(message) + "</p>";
  }

  function abortSuggestionRequest() {
    window.clearTimeout(state.suggestionTimer);
    if (state.suggestionController) {
      state.suggestionController.abort();
      state.suggestionController = null;
    }
    state.suggestionRequestId++;
  }

  function queueSuggestions(query) {
    updateClearButton();
    const name = query.trim();

    if (name.length < 2) {
      abortSuggestionRequest();
      hideSuggestions();
      return;
    }

    const cached = state.suggestionCache.get(name.toLowerCase());
    if (cached && Date.now() - cached.time < SUGGESTION_TTL_MS) {
      abortSuggestionRequest();
      renderSuggestions(cached.results);
      return;
    }

    abortSuggestionRequest();
    showSuggestions(suggestionMessage("Searching cities…", false));

    const id = state.suggestionRequestId;
    state.suggestionTimer = window.setTimeout(async () => {
      const controller = new AbortController();
      state.suggestionController = controller;
      try {
        const results = await SkyCastAPI.searchCities(name, { signal: controller.signal, count: 6 });
        if (id !== state.suggestionRequestId || dom.searchInput.value.trim() !== name) return;
        state.suggestionCache.set(name.toLowerCase(), { results: results, time: Date.now() });
        renderSuggestions(results);
      } catch (error) {
        if (error && error.code === "aborted") return;
        if (id !== state.suggestionRequestId) return;
        showSuggestions(suggestionMessage("We couldn't load city suggestions. Check your connection and try again.", true));
      } finally {
        if (id === state.suggestionRequestId) state.suggestionController = null;
      }
    }, 280);
  }

  function renderSuggestions(results) {
    state.suggestions = results;
    state.activeSuggestion = -1;

    if (!results.length) {
      const query = dom.searchInput.value.trim();
      showSuggestions(suggestionMessage('No cities found for "' + query + '". Try a different spelling.', false));
      return;
    }

    const markup = results.map((place, index) => {
      const meta = [place.admin1, place.country].filter(Boolean).join(", ") || place.countryCode || "Location";
      return (
        '<button class="search-suggestion" type="button" role="option" aria-selected="false" data-index="' + index + '">' +
          '<span class="search-suggestion__name">' + escapeHtml(place.name) + "</span>" +
          '<span class="search-suggestion__meta">' + escapeHtml(meta) + "</span>" +
        "</button>"
      );
    }).join("");

    showSuggestions(markup);
  }

  function setActiveSuggestion(index) {
    const buttons = dom.suggestions.querySelectorAll(".search-suggestion");
    if (!buttons.length) return;

    state.activeSuggestion = (index + buttons.length) % buttons.length;
    buttons.forEach((button, i) => {
      const active = i === state.activeSuggestion;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
      if (active) button.scrollIntoView({ block: "nearest" });
    });
  }

  function selectSuggestion(index) {
    const place = state.suggestions[index];
    if (!place) return;

    dom.searchInput.value = place.name;
    updateClearButton();
    hideSuggestions();
    dom.locationBtn.classList.remove("is-active");
    loadWeatherForLocation(place, {
      displayName: locationName(place),
      persist: true,
    });
  }

  /* ---------- Units ---------- */
  function setUnit(unit) {
    if (unit !== "celsius" && unit !== "fahrenheit") return;
    if (unit === state.unit) return;

    state.unit = unit;
    dom.unitButtons.forEach((button) => {
      const active = button.dataset.unit === unit;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    try { localStorage.setItem(UNIT_KEY, unit); } catch (_) { /* storage unavailable */ }
    renderAll();
  }

  /* ---------- Events ---------- */
  function bindEvents() {
    dom.form.addEventListener("submit", (event) => {
      event.preventDefault();
      abortSuggestionRequest();
      hideSuggestions();
      dom.locationBtn.classList.remove("is-active");
      loadWeatherForCity(dom.searchInput.value);
      dom.searchInput.blur();
    });

    dom.searchInput.addEventListener("input", (event) => {
      dom.locationBtn.classList.remove("is-active");
      queueSuggestions(event.target.value);
    });

    dom.searchInput.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        hideSuggestions();
        return;
      }

      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const buttons = dom.suggestions.querySelectorAll(".search-suggestion");
        if (!buttons.length) return;
        event.preventDefault();
        if (dom.suggestions.hidden) renderSuggestions(state.suggestions);
        setActiveSuggestion(state.activeSuggestion + (event.key === "ArrowDown" ? 1 : -1));
        return;
      }

      if (event.key === "Enter") {
        if (state.suggestions.length) {
          event.preventDefault();
          selectSuggestion(state.activeSuggestion >= 0 ? state.activeSuggestion : 0);
        }
      }
    });

    dom.form.addEventListener("focusout", (event) => {
      if (dom.form.contains(event.relatedTarget)) return;
      window.setTimeout(() => {
        if (!dom.form.contains(document.activeElement)) hideSuggestions();
      }, 120);
    });

    dom.searchClear.addEventListener("click", () => {
      dom.searchInput.value = "";
      updateClearButton();
      abortSuggestionRequest();
      hideSuggestions();
      dom.searchInput.focus();
    });

    dom.suggestions.addEventListener("mousedown", (event) => event.preventDefault());
    dom.suggestions.addEventListener("click", (event) => {
      const button = event.target.closest(".search-suggestion");
      if (button) selectSuggestion(Number(button.dataset.index));
    });

    dom.locationBtn.addEventListener("click", detectLocation);

    dom.statusRetry.addEventListener("click", () => {
      if (typeof state.retryAction === "function") state.retryAction();
    });

    dom.unitButtons.forEach((button) => {
      button.addEventListener("click", () => setUnit(button.dataset.unit));
    });

    dom.sceneButtons.forEach((button) => {
      button.addEventListener("click", () => previewScene(button.dataset.scene));
    });

    dom.previewReset.addEventListener("click", resetPreview);

    dom.navLinks.forEach((link) => {
      link.addEventListener("click", () => {
        dom.navLinks.forEach((item) => item.classList.remove("is-active"));
        link.classList.add("is-active");
      });
    });

    /* Drag + keyboard scrolling for the hourly strip. */
    let dragging = false;
    let startX = 0;
    let startScroll = 0;

    dom.hourlyTrack.addEventListener("pointerdown", (event) => {
      if (event.pointerType !== "mouse") return;
      dragging = true;
      startX = event.clientX;
      startScroll = dom.hourlyTrack.scrollLeft;
      dom.hourlyTrack.classList.add("is-dragging");
    });

    window.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      dom.hourlyTrack.scrollLeft = startScroll - (event.clientX - startX);
    });

    window.addEventListener("pointerup", () => {
      dragging = false;
      dom.hourlyTrack.classList.remove("is-dragging");
    });

    dom.hourlyTrack.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      dom.hourlyTrack.scrollBy({
        left: event.key === "ArrowRight" ? 120 : -120,
        behavior: "smooth",
      });
    });

    /* Image fallback: local SVG, then the flat media background. */
    dom.heroImage.addEventListener("error", () => {
      const img = dom.heroImage;
      if (img.dataset.fallbackApplied === "false") {
        img.dataset.fallbackApplied = "true";
        img.src = FALLBACK_IMAGE;
        img.alt = "Weather image unavailable";
        img.classList.remove("is-changing");
        img.classList.add("is-fallback");
      } else {
        img.removeAttribute("src");
        img.classList.remove("is-loaded");
        dom.heroMedia.classList.add("hero__media--fallback");
      }
    });

    dom.heroImage.addEventListener("load", () => {
      dom.heroImage.classList.add("is-loaded");
      dom.heroImage.classList.remove("is-changing");
    });
  }

  /* ---------- Init ---------- */
  function init() {
    try {
      const savedUnit = localStorage.getItem(UNIT_KEY);
      if (savedUnit === "fahrenheit" || savedUnit === "celsius") state.unit = savedUnit;
      const savedCity = localStorage.getItem(CITY_KEY);
      if (savedCity && savedCity.length <= 80) state.city = savedCity;
    } catch (_) { /* storage unavailable */ }

    dom.unitButtons.forEach((button) => {
      const active = button.dataset.unit === state.unit;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });

    dom.searchInput.value = state.city;
    updateClearButton();
    bindEvents();
    renderEmpty();
    applyHeroImage("cloudy");

    if (!window.SkyCastAPI) {
      state.retryAction = null;
      setStatus("error", "The weather API module failed to load. Check api.js and refresh.", false);
      return;
    }

    loadWeatherForCity(state.city);
  }

  init();
})();
