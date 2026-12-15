'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { weatherCity, fetchWeather } = require('../lib/slop-weather');

test('validates city input before making a weather request', () => {
  assert.equal(weatherCity(' Vienna, Austria '), 'Vienna, Austria');
  for (const value of ['', 'x', 'abc\n123', 'x'.repeat(81), {}]) assert.equal(weatherCity(value), '');
});

test('uses only the selected city and approximate city coordinates in weather requests', async () => {
  const seen = [];
  const fixtures = [
    { results: [{ name: 'Vienna', country_code: 'AT', latitude: 48.20849, longitude: 16.37208 }] },
    { current: { temperature_2m: 12.3, weather_code: 3 } }
  ];
  const weather = await fetchWeather('Vienna, Austria', (url, options) => {
    seen.push(new URL(url));
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    return Promise.resolve(Response.json(fixtures.shift()));
  });
  assert.equal(seen[0].hostname, 'geocoding-api.open-meteo.com');
  assert.equal(seen[0].searchParams.get('name'), 'Vienna, Austria');
  assert.equal(seen[1].hostname, 'api.open-meteo.com');
  assert.equal(seen[1].searchParams.get('latitude'), '48.21');
  assert.equal(seen[1].searchParams.get('longitude'), '16.37');
  assert.deepEqual(weather, { place: 'Vienna, AT', temperature: 12, conditions: 'overcast skies' });
});
