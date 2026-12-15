'use strict';

const { fetchBounded } = require('./bounded-fetch');

function weatherCity(input) {
  const city = typeof input === 'string' ? input.trim() : '';
  return city.length >= 2 && city.length <= 80 && !/[\x00-\x1f\x7f]/.test(city) ? city : '';
}

function weatherDescription(code) {
  if (code === 0) return 'clear skies';
  if (code === 1) return 'mostly clear skies';
  if (code === 2) return 'partly cloudy skies';
  if (code === 3) return 'overcast skies';
  if ([45, 48].includes(code)) return 'fog';
  if ([51, 53, 55, 56, 57].includes(code)) return 'drizzle';
  if ([61, 63, 65, 66, 67, 80, 81, 82].includes(code)) return 'rain';
  if ([71, 73, 75, 77, 85, 86].includes(code)) return 'snow';
  if ([95, 96, 99].includes(code)) return 'thunderstorms';
  return '';
}

async function fetchWeather(city, fetchImpl) {
  async function get(url) {
    const result = await fetchBounded(fetchImpl, url.href, {
      max: 32_768, timeoutMs: 5500,
      init: { credentials: 'omit', cache: 'no-store', redirect: 'error' }
    });
    if (!result.response.ok || result.truncated) throw new Error('Weather service unavailable');
    return JSON.parse(result.bytes.toString('utf8'));
  }
  const search = new URL('https://geocoding-api.open-meteo.com/v1/search');
  search.search = new URLSearchParams({ name: city, count: '1', language: 'en', format: 'json' });
  const place = (await get(search))?.results?.[0];
  if (!place || typeof place.name !== 'string' || !Number.isFinite(place.latitude) || !Number.isFinite(place.longitude) ||
      Math.abs(place.latitude) > 90 || Math.abs(place.longitude) > 180) return null;

  const forecast = new URL('https://api.open-meteo.com/v1/forecast');
  forecast.search = new URLSearchParams({
    latitude: place.latitude.toFixed(2), longitude: place.longitude.toFixed(2),
    current: 'temperature_2m,weather_code', temperature_unit: 'celsius'
  });
  const current = (await get(forecast))?.current;
  const temp = current?.temperature_2m;
  if (!Number.isFinite(temp) || temp < -100 || temp > 70) throw new Error('Invalid weather response');
  return {
    place: [place.name, place.country_code].filter(part => typeof part === 'string' && part)
      .join(', ').replace(/[\x00-\x1f\x7f]/g, '').slice(0, 100),
    temperature: Math.round(temp),
    conditions: weatherDescription(current.weather_code)
  };
}

module.exports = { weatherCity, fetchWeather };
