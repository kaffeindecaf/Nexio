'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createErrorReporting } = require('../lib/error-reporting');
const { errorReportEndpoint } = require('../lib/error-report-schema');

const url = 'https://errors.example.test/v1/errors';
const metadata = { platform: 'win32', arch: 'x64', version: '2.10.0', osVersion: '11', backend: 'default' };
const failure = { ...metadata, event: 'main-crash', reason: 'native-crash' };

function fixture(t, options = {}) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'nexio-errors-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const create = overrides => createErrorReporting({
    directory, endpoint: url, metadata: () => metadata, enabled: () => true, maySend: () => true,
    fetchReport: async () => new Response(null, { status: 204 }), ...options, ...overrides
  });
  return { create, file: path.join(directory, 'anonymous-errors.json') };
}

test('Windows keeps only catastrophic events and retries them after restart', async t => {
  const { create, file } = fixture(t);
  const before = create({ maySend: () => false });
  before.load();
  before.record('renderer-crash', 'crashed');
  before.record('main-crash', 'a confidential path or exception');
  assert.equal(fs.existsSync(file), false);
  before.record(failure.event, failure.reason);
  before.record(failure.event, failure.reason);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).length, 1);
  const accepted = [];
  const { default: worker } = await import('../error-receiver/worker.mjs');
  const after = create({
    fetchReport: async (target, options) => {
      assert.equal(options.credentials, 'omit');
      assert.equal(options.redirect, 'error');
      assert.deepEqual(JSON.parse(options.body), failure);
      return worker.fetch(new Request(target, options), { ERRORS: { writeDataPoint: point => accepted.push(point) } });
    }
  });
  after.load();
  await after.flush();
  assert.deepEqual(accepted, [{ indexes: ['main-crash'], blobs: ['native-crash', 'win32', '2.10.0', '11', 'x64', 'default'] }]);
  assert.equal(fs.existsSync(file), false);
});

test('macOS and Linux accept renderer and graphics errors with fixed fields', async () => {
  const { default: worker } = await import('../error-receiver/worker.mjs');
  const accepted = [];
  const env = { ERRORS: { writeDataPoint: point => accepted.push(point) } };
  const submit = report => worker.fetch(new Request(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1', Cookie: 'private=1' },
    body: JSON.stringify(report)
  }), env);
  for (const [platform, backend] of [['darwin', 'default'], ['linux', 'wayland']]) {
    for (const event of ['renderer-crash', 'graphics-failure', 'utility-failure']) {
      assert.equal((await submit({ ...metadata, platform, backend, event, reason: 'oom' })).status, 204);
    }
  }
  assert.equal((await submit({ ...failure, event: 'renderer-crash', reason: 'crashed' })).status, 400);
  assert.equal((await submit({ ...failure, url: 'https://private.example.test/' })).status, 400);
  assert.equal((await submit({ ...failure, reason: 'a'.repeat(2048) })).status, 400);
  assert.equal(accepted.length, 6);
  assert.doesNotMatch(JSON.stringify(accepted), /192\.0\.2\.1|private/);
});

test('Linux failures queued offline reach the receiver after restart, then opt-out stops reporting', async t => {
  const { default: worker } = await import('../error-receiver/worker.mjs');
  const received = [];
  let enabled = true;
  const { create, file } = fixture(t, {
    metadata: () => ({ ...metadata, platform: 'linux', osVersion: '6.12', backend: 'wayland' }),
    enabled: () => enabled,
    fetchReport: (endpoint, options) => worker.fetch(new Request(endpoint, options),
      { ERRORS: { writeDataPoint: point => received.push(point) } })
  });
  const offline = create({ maySend: () => false });
  offline.record('renderer-crash', 'oom');
  offline.record('desktop-integration-failure', 'default-browser-registration');
  assert.equal(received.length, 0);

  const online = create();
  online.load();
  await online.flush();
  assert.deepEqual(received, [{
    indexes: ['renderer-crash'], blobs: ['oom', 'linux', '2.10.0', '6.12', 'x64', 'wayland']
  }]);

  enabled = false;
  online.refreshPreference();
  online.record('keyring-failure', 'secure-storage-unavailable');
  await online.flush();
  assert.equal(received.length, 1);
  assert.equal(fs.existsSync(file), false);
});

test('disabling reporting aborts uploads and removes pending reports', async t => {
  let enabled = true;
  let signal;
  const { create, file } = fixture(t, {
    enabled: () => enabled,
    fetchReport: async (_url, request) => {
      signal = request.signal;
      return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
    }
  });
  const reporter = create();
  reporter.load();
  reporter.record(failure.event, failure.reason, { scheduleUpload: false });
  const upload = reporter.flush();
  enabled = false;
  reporter.refreshPreference();
  await upload;
  assert.equal(signal.aborted, true);
  assert.equal(fs.existsSync(file), false);
  reporter.record(failure.event, failure.reason);
  assert.equal(fs.existsSync(file), false);
});

test('proxy transitions block uploads and expired queues are deleted', async t => {
  let maySend = false;
  let now = 1;
  let fetches = 0;
  const { create, file } = fixture(t, {
    maySend: () => maySend,
    now: () => now,
    fetchReport: async () => { fetches++; return new Response(null, { status: 204 }); }
  });
  const before = create();
  before.record(failure.event, failure.reason);
  await before.flush();
  assert.equal(fetches, 0);
  now += 8 * 86400000;
  maySend = true;
  const after = create();
  after.load();
  await after.flush();
  assert.equal(fetches, 0);
  assert.equal(fs.existsSync(file), false);
});

test('only an HTTPS endpoint without embedded credentials or tracking parameters is accepted', () => {
  assert.equal(errorReportEndpoint(url), url);
  for (const value of ['http://example.test/v1/errors', 'https://user@example.test/v1/errors',
    'https://example.test/v1/errors?tracking=yes', 'https://example.test/wrong']) assert.equal(errorReportEndpoint(value), null);
});
