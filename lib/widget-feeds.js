'use strict';

const { fetchBounded } = require('./bounded-fetch');

const RATES_REFRESH = 60 * 60_000;

function createExchangeRatesFeed(fetch, now = Date.now) {
  const rates = { data: null, next: 0, pending: null };

  async function loadRates() {
    const { response, bytes, truncated } = await fetchBounded(fetch,
      'https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD,GBP,JPY', {
        max: 256 * 1024, timeoutMs: 12000, init: { credentials: 'omit', redirect: 'error' }
      });
    if (!response.ok || truncated) throw new Error('Could not load exchange rates');
    return JSON.parse(bytes.toString('utf8'));
  }

  return function exchangeRates() {
    if (rates.pending) return rates.pending;
    if (rates.next > now()) return rates.data;
    rates.next = now() + RATES_REFRESH;
    rates.pending = loadRates().then(payload => {
      const quotes = ['USD', 'GBP', 'JPY'].flatMap(code => Number.isFinite(payload?.rates?.[code]) ? [{ code, value: payload.rates[code] }] : []);
      if (!quotes.length || !/^\d{4}-\d{2}-\d{2}$/.test(payload?.date)) throw new Error('Invalid rates');
      rates.data = { quotes, date: payload.date };
    }).catch(() => {
      if (!rates.data?.quotes) { rates.data = { error: 'Exchange rates are unavailable.' }; rates.next = now() + 5 * 60_000; }
    }).finally(() => { rates.pending = null; }).then(() => rates.data);
    return rates.pending;
  };
}

module.exports = { createExchangeRatesFeed };
