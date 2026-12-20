/* ============================================================
   SkyCast API layer
   Reusable Open-Meteo helpers. No API key. No UI logic.
   ============================================================ */

(function (global) {
  "use strict";

  const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
  const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
  const REVERSE_GEOCODE_URL = "https://api.bigdatacloud.net/data/reverse-geocode-client";
  const DEFAULT_TIMEOUT_MS = 12000;

  const CURRENT_VARIABLES = [
    "temperature_2m",
    "apparent_temperature",
    "relative_humidity_2m",
    "weather_code",
    "wind_speed_10m",
    "uv_index",
  ].join(",");

  const HOURLY_VARIABLES = [
    "temperature_2m",
    "weather_code",
    "precipitation_probability",
  ].join(",");

  const DAILY_VARIABLES = [
    "weather_code",
    "temperature_2m_max",
    "temperature_2m_min",
    "sunrise",
    "sunset",
    "uv_index_max",
  ].join(",");

  class SkyCastApiError extends Error {
    constructor(code, message, status) {
      super(message);
      this.name = "SkyCastApiError";
      this.code = code;
      this.status = status || null;
    }
  }

  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  function toNumber(value) {
    if (value === null || value === undefined || value === "") return null;
    const number = typeof value === "number" ? value : Number(value);
    return Number.isFinite(number) ? number : null;
  }

  function invalidResponse() {
    return new SkyCastApiError(
      "invalid",
      "The weather service returned incomplete data. Please try again."
    );
  }

  function alignedArray(source, length) {
    return Array.isArray(source) && source.length === length ? source : Array(length).fill(null);
  }

  /* ---------- Core fetch helper ---------- */
  async function requestJson(url, options) {
    const settings = options || {};
    const controller = new AbortController();
    const externalSignal = settings.signal || null;
    let externalAborted = false;

    function abortFromExternalSignal() {
      externalAborted = true;
      controller.abort();
    }

    if (externalSignal) {
      if (externalSignal.aborted) {
        abortFromExternalSignal();
      } else {
        externalSignal.addEventListener("abort", abortFromExternalSignal, { once: true });
      }
    }

    const timeoutId = setTimeout(
      () => controller.abort(),
      settings.timeoutMs || DEFAULT_TIMEOUT_MS
    );

    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "application/json" },
      });

      let payload;
      try {
        payload = await response.json();
      } catch (_) {
        throw new SkyCastApiError(
          "invalid",
          "The weather service returned an unreadable response. Please try again."
        );
      }

      if (!response.ok) {
        const reason = isObject(payload) && typeof payload.reason === "string" ? payload.reason : "";
        throw new SkyCastApiError(
          "http",
          reason
            ? "The weather service rejected the request: " + reason
            : "The weather service is unavailable right now. Please try again.",
          response.status
        );
      }

      if (!isObject(payload)) throw invalidResponse();

      if (payload.error === true) {
        const reason = typeof payload.reason === "string" ? payload.reason : "";
        throw new SkyCastApiError(
          "http",
          reason ? "The weather service reported: " + reason : "The weather service reported an error.",
          response.status
        );
      }

      return payload;
    } catch (error) {
      if (error instanceof SkyCastApiError) throw error;

      if (controller.signal.aborted) {
        if (externalAborted || (externalSignal && externalSignal.aborted)) {
          throw new SkyCastApiError("aborted", "Request cancelled.");
        }
        throw new SkyCastApiError(
          "timeout",
          "The weather service took too long to respond. Please try again."
        );
      }

      throw new SkyCastApiError(
        "network",
        "We couldn't reach the weather service. Check your connection and try again."
      );
    } finally {
      clearTimeout(timeoutId);
      if (externalSignal) {
        externalSignal.removeEventListener("abort", abortFromExternalSignal);
      }
    }
  }

  /* ---------- Geocoding ---------- */
  function normalizeLocation(result) {
    if (!isObject(result)) return null;

    const latitude = toNumber(result.latitude);
    const longitude = toNumber(result.longitude);
    if (latitude === null || longitude === null) return null;

    const name = typeof result.name === "string" ? result.name.trim() : "";
    if (!name) return null;

    return {
      id: result.id === undefined ? null : result.id,
      name: name,
      admin1: typeof result.admin1 === "string" ? result.admin1 : "",
      country: typeof result.country === "string" ? result.country : "",
      countryCode: typeof result.country_code === "string" ? result.country_code : "",
      timezone: typeof result.timezone === "string" ? result.timezone : "",
      latitude: latitude,
      longitude: longitude,
    };
  }

  async function searchCities(query, options) {
    const name = typeof query === "string" ? query.trim() : "";
    if (!name) {
      throw new SkyCastApiError("input", "Enter a city name to search.");
    }

    const settings = options || {};
    const params = new URLSearchParams({
      name: name,
      count: String(settings.count || 6),
      language: "en",
      format: "json",
    });

    const data = await requestJson(GEOCODING_URL + "?" + params.toString(), settings);
    // Open-Meteo omits `results` entirely when nothing matches.
    if (data.results === undefined) return [];
    if (!Array.isArray(data.results)) throw invalidResponse();

    return data.results.map(normalizeLocation).filter(Boolean);
  }

  async function geocodeCity(query, options) {
    const name = typeof query === "string" ? query.trim() : "";
    if (!name) {
      throw new SkyCastApiError("input", "Enter a city name to search.");
    }

    const results = await searchCities(name, options || {});
    if (results.length === 0) {
      throw new SkyCastApiError(
        "not-found",
        'We couldn\'t find "' + name + '". Try a nearby city or include the country.'
      );
    }

    return results[0];
  }

  /* ---------- Forecast ---------- */
  function normalizeHourly(hourly) {
    const times = hourly.time;
    const length = times.length;
    const temperatures = alignedArray(hourly.temperature_2m, length);
    const codes = alignedArray(hourly.weather_code, length);
    const probabilities = alignedArray(hourly.precipitation_probability, length);

    return times.map((time, index) => ({
      time: typeof time === "string" ? time : "",
      temperatureC: toNumber(temperatures[index]),
      weatherCode: toNumber(codes[index]),
      precipitationProbability: toNumber(probabilities[index]),
    }));
  }

  function normalizeDaily(daily) {
    const times = daily.time;
    const length = times.length;
    const codes = alignedArray(daily.weather_code, length);
    const highs = alignedArray(daily.temperature_2m_max, length);
    const lows = alignedArray(daily.temperature_2m_min, length);
    const sunrises = alignedArray(daily.sunrise, length);
    const sunsets = alignedArray(daily.sunset, length);
    const uvMax = alignedArray(daily.uv_index_max, length);

    return times.map((time, index) => ({
      time: typeof time === "string" ? time : "",
      weatherCode: toNumber(codes[index]),
      temperatureMaxC: toNumber(highs[index]),
      temperatureMinC: toNumber(lows[index]),
      sunrise: typeof sunrises[index] === "string" ? sunrises[index] : "",
      sunset: typeof sunsets[index] === "string" ? sunsets[index] : "",
      uvIndexMax: toNumber(uvMax[index]),
    }));
  }

  async function getForecast(location, options) {
    if (!isObject(location)) {
      throw new SkyCastApiError("input", "A valid location is required.");
    }

    const latitude = toNumber(location.latitude);
    const longitude = toNumber(location.longitude);
    if (latitude === null || longitude === null) {
      throw new SkyCastApiError("input", "A valid location is required.");
    }

    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      current: CURRENT_VARIABLES,
      hourly: HOURLY_VARIABLES,
      daily: DAILY_VARIABLES,
      timezone: "auto",
      forecast_days: "7",
      wind_speed_unit: "kmh",
      temperature_unit: "celsius",
    });

    const data = await requestJson(FORECAST_URL + "?" + params.toString(), options || {});

    const current = data.current;
    const hourly = data.hourly;
    const daily = data.daily;

    if (!isObject(current) || !isObject(hourly) || !isObject(daily)) {
      throw invalidResponse();
    }

    if (typeof current.time !== "string" || !current.time) {
      throw invalidResponse();
    }

    const hourlyRequired = ["time", "temperature_2m", "weather_code"];
    if (!hourlyRequired.every((key) => Array.isArray(hourly[key])) || hourly.time.length === 0) {
      throw invalidResponse();
    }

    const dailyRequired = ["time", "weather_code", "temperature_2m_max", "temperature_2m_min"];
    if (!dailyRequired.every((key) => Array.isArray(daily[key])) || daily.time.length === 0) {
      throw invalidResponse();
    }

    return {
      location: location,
      timezone: typeof data.timezone === "string" ? data.timezone : location.timezone || "auto",
      utcOffsetSeconds: toNumber(data.utc_offset_seconds),
      current: {
        time: current.time,
        temperatureC: toNumber(current.temperature_2m),
        apparentTemperatureC: toNumber(current.apparent_temperature),
        humidity: toNumber(current.relative_humidity_2m),
        weatherCode: toNumber(current.weather_code),
        windSpeedKmh: toNumber(current.wind_speed_10m),
        uvIndex: toNumber(current.uv_index),
      },
      hourly: normalizeHourly(hourly),
      daily: normalizeDaily(daily),
    };
  }

  async function getWeatherForCity(city, options) {
    const location = await geocodeCity(city, options);
    return getForecast(location, options);
  }

  /* Optional reverse geocoding, used only after an explicit geolocation click. */
  async function reverseGeocode(latitude, longitude, options) {
    const lat = toNumber(latitude);
    const lon = toNumber(longitude);
    if (lat === null || lon === null) {
      throw new SkyCastApiError("input", "Valid coordinates are required.");
    }

    const params = new URLSearchParams({
      latitude: String(lat),
      longitude: String(lon),
      localityLanguage: "en",
    });

    const data = await requestJson(REVERSE_GEOCODE_URL + "?" + params.toString(), options || {});
    if (!isObject(data)) throw invalidResponse();

    const name = data.city || data.locality || data.principalSubdivision || "Current location";

    return {
      id: null,
      name: typeof name === "string" ? name : "Current location",
      admin1: typeof data.principalSubdivision === "string" ? data.principalSubdivision : "",
      country: typeof data.countryName === "string" ? data.countryName : "",
      countryCode: typeof data.countryCode === "string" ? data.countryCode : "",
      timezone: "",
      latitude: lat,
      longitude: lon,
      source: "geolocation",
    };
  }

  const api = {
    SkyCastApiError: SkyCastApiError,
    searchCities: searchCities,
    geocodeCity: geocodeCity,
    getForecast: getForecast,
    getWeatherForCity: getWeatherForCity,
    reverseGeocode: reverseGeocode,
  };

  global.SkyCastAPI = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
