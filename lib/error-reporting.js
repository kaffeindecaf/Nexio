'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { writeAtomic } = require('./profile-backups');
const { isErrorReport, errorReportEndpoint } = require('./error-report-schema');

const MAX_PENDING = 16;
const MAX_AGE = 7 * 86400000;
const RETRY_DELAY = 5 * 60000;

function createErrorReporting({ directory, endpoint, metadata, enabled, maySend, fetchReport = fetch, now = Date.now }) {
  const file = path.join(directory, 'anonymous-errors.json');
  const destination = errorReportEndpoint(endpoint);
  let pending = [];
  let timer;
  let request;

  function persist() {
    try {
      if (pending.length) {
        fs.mkdirSync(directory, { recursive: true });
        writeAtomic(file, JSON.stringify(pending));
      } else {
        fs.rmSync(file, { force: true });
      }
    } catch { }
  }

  function cancelUpload() {
    clearTimeout(timer);
    timer = null;
    request?.abort();
  }

  function refreshPreference() {
    if (!destination || !enabled()) {
      cancelUpload();
      pending = [];
      persist();
      return;
    }
    if (!maySend()) cancelUpload();
    else schedule();
  }

  function validPending(entry) {
    return entry && Number.isFinite(entry.created) && entry.created <= now() &&
      now() - entry.created < MAX_AGE && isErrorReport(entry.report);
  }

  function load() {
    if (destination && enabled()) {
      try {
        if (fs.statSync(file).size <= 8192) {
          const entries = JSON.parse(fs.readFileSync(file, 'utf8'));
          if (Array.isArray(entries)) pending = entries.filter(validPending).slice(0, MAX_PENDING);
        }
      } catch { }
    }
    persist();
  }

  function record(event, reason, { scheduleUpload = true } = {}) {
    if (!destination || !enabled()) return;
    const report = { event, reason, ...metadata() };
    if (!isErrorReport(report)) return;
    pending = pending.filter(validPending);
    if (!pending.some(entry => JSON.stringify(entry.report) === JSON.stringify(report))) {
      const entry = { created: now(), report };
      if (event === 'main-crash' || event === 'startup-failure') pending.unshift(entry);
      else pending.push(entry);
      pending = pending.slice(0, MAX_PENDING);
      persist();
    }
    if (scheduleUpload) schedule();
  }

  function schedule(delay = 15000) {
    if (timer || request || !destination || !enabled() || !maySend() || !pending.length) return;
    timer = setTimeout(() => { timer = null; void flush(); }, delay);
    timer.unref();
  }

  async function flush() {
    if (request || !destination || !enabled() || !maySend()) return;
    const valid = pending.filter(validPending);
    if (valid.length !== pending.length) { pending = valid; persist(); }
    const entry = pending[0];
    if (!entry) return;
    const controller = request = new AbortController();
    let delay = RETRY_DELAY;
    try {
      const response = await fetchReport(destination, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(entry.report),
        credentials: 'omit',
        redirect: 'error',
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)])
      });
      if (controller.signal.aborted) return;
      if (response.status === 204 || response.status === 400 || response.status === 413) {
        pending = pending.filter(candidate => candidate !== entry);
        persist();
        delay = 15000;
      }
      await response.body?.cancel();
    } catch { }
    finally {
      request = null;
      schedule(delay);
    }
  }

  return { load, record, refreshPreference, flush };
}

module.exports = { createErrorReporting };
