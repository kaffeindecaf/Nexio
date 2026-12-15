'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  createModrinthClient,
  normalizeModrinthVersion,
  formatDownloads
} = require('../lib/modrinth');

function mockJsonResponse(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() {
      return body;
    }
  };
}

test('normalizeModrinthVersion maps Eaglercraft and Minecraft versions', () => {
  assert.deepEqual(normalizeModrinthVersion('1.8.8'), ['1.8.8', '1.8.9']);
  assert.deepEqual(normalizeModrinthVersion('1.8.9'), ['1.8.8', '1.8.9']);
  assert.deepEqual(normalizeModrinthVersion('1.12.2'), ['1.12.2']);
  assert.deepEqual(normalizeModrinthVersion('1.21'), ['1.21', '1.21.1', '1.21.4']);
  assert.deepEqual(normalizeModrinthVersion('1.5.2'), ['1.5.2']);
  assert.deepEqual(normalizeModrinthVersion('1.20.4'), ['1.20.4']);
  assert.deepEqual(normalizeModrinthVersion('1.19'), ['1.19']);
  assert.deepEqual(normalizeModrinthVersion('custom'), []);
  assert.deepEqual(normalizeModrinthVersion('CUSTOM'), []);
  assert.deepEqual(normalizeModrinthVersion(''), []);
  assert.deepEqual(normalizeModrinthVersion('not-a-version'), []);
  assert.deepEqual(normalizeModrinthVersion(null), []);
});

test('formatDownloads formats counts cleanly', () => {
  assert.equal(formatDownloads(1250000), '1.3M');
  assert.equal(formatDownloads(2000000), '2M');
  assert.equal(formatDownloads(42300), '42.3K');
  assert.equal(formatDownloads(1000), '1K');
  assert.equal(formatDownloads(850), '850');
  assert.equal(formatDownloads(0), '0');
  assert.equal(formatDownloads(-5), '0');
  assert.equal(formatDownloads(NaN), '0');
  assert.equal(formatDownloads(1500000000), '1.5B');
});

test('search builds Modrinth v2 URL/facets and normalizes hits safely', async () => {
  const seen = [];
  const client = createModrinthClient({
    now: () => 1700000000000,
    fetchFn: async (url, init) => {
      seen.push({ url: new URL(url), init });
      return mockJsonResponse({
        total_hits: 2,
        hits: [
          {
            project_id: 'AANobbMI',
            slug: 'sodium',
            title: 'Sodium',
            description: 'Modern rendering engine',
            author: 'jellysquid3',
            icon_url: 'https://cdn.modrinth.com/data/AANobbMI/icon.png',
            downloads: 1250000,
            categories: ['optimization', 'fabric', 'quilt', 'performance', 'extra-ignored']
          },
          {
            project_id: 'badIcon1',
            slug: 'unsafe-icon-mod',
            title: 'Unsafe Icon Mod',
            description: 'Tests non-https icon rejection',
            author: 'tester',
            icon_url: 'http://cdn.modrinth.com/insecure.png',
            downloads: 850,
            categories: ['utility']
          },
          {
            project_id: 'jsIcon2',
            slug: 'js-icon-mod',
            title: 'JS Icon Mod',
            description: 'Tests javascript: icon rejection',
            author: 'tester',
            icon_url: 'javascript:alert(1)',
            downloads: 42300,
            categories: []
          }
        ]
      });
    }
  });

  const res = await client.search({ query: '  sodium\x00  ', version: '1.8.8', limit: 99 });
  assert.equal(res.ok, true);
  assert.equal(res.totalHits, 2);
  assert.equal(res.version, '1.8.8');
  assert.equal(res.fetchedAt, 1700000000000);

  assert.equal(seen.length, 1);
  assert.equal(seen[0].url.origin + seen[0].url.pathname, 'https://api.modrinth.com/v2/search');
  assert.equal(seen[0].url.searchParams.get('query'), 'sodium');
  assert.equal(seen[0].url.searchParams.get('limit'), '25');
  assert.equal(seen[0].url.searchParams.get('index'), 'downloads');
  assert.deepEqual(JSON.parse(seen[0].url.searchParams.get('facets')), [
    ['project_type:mod'],
    ['versions:1.8.8', 'versions:1.8.9']
  ]);
  assert.equal(
    seen[0].init.headers['User-Agent'],
    'Nexio-Browser/2.10 (https://github.com/kaffein)'
  );
  assert.ok(seen[0].init.signal instanceof AbortSignal);

  assert.equal(res.mods.length, 3);
  assert.deepEqual(res.mods[0], {
    id: 'AANobbMI',
    slug: 'sodium',
    title: 'Sodium',
    description: 'Modern rendering engine',
    author: 'jellysquid3',
    iconUrl: 'https://cdn.modrinth.com/data/AANobbMI/icon.png',
    downloads: 1250000,
    downloadsText: '1.3M',
    categories: ['optimization', 'fabric', 'quilt', 'performance'],
    url: 'https://modrinth.com/mod/sodium',
    versionQuery: '1.8.8'
  });
  assert.equal(res.mods[1].iconUrl, '');
  assert.equal(res.mods[1].downloadsText, '850');
  assert.equal(res.mods[2].iconUrl, '');
  assert.equal(res.mods[2].downloadsText, '42.3K');
});

test('search omits version facet group for custom version', async () => {
  let capturedUrl = null;
  const client = createModrinthClient({
    fetchFn: async url => {
      capturedUrl = new URL(url);
      return mockJsonResponse({ hits: [], total_hits: 0 });
    }
  });

  const res = await client.search({ query: 'fps', version: 'custom', limit: 0 });
  assert.equal(res.ok, true);
  assert.equal(capturedUrl.searchParams.get('limit'), '1');
  assert.deepEqual(JSON.parse(capturedUrl.searchParams.get('facets')), [['project_type:mod']]);
});

test('search caches results for 60 seconds and refetches after expiry', async () => {
  let clock = 100_000;
  let calls = 0;
  const client = createModrinthClient({
    now: () => clock,
    fetchFn: async () => {
      calls += 1;
      return mockJsonResponse({
        total_hits: calls,
        hits: [
          {
            project_id: `id-${calls}`,
            slug: `mod-${calls}`,
            title: `Mod ${calls}`,
            description: '',
            author: 'dev',
            icon_url: '',
            downloads: calls * 100,
            categories: []
          }
        ]
      });
    }
  });

  const first = await client.search({ query: 'hud', version: '1.12.2', limit: 10 });
  clock += 30_000;
  const second = await client.search({ query: 'hud', version: '1.12.2', limit: 10 });
  assert.equal(calls, 1);
  assert.equal(second.mods[0].id, first.mods[0].id);

  clock += 30_000;
  const third = await client.search({ query: 'hud', version: '1.12.2', limit: 10 });
  assert.equal(calls, 2);
  assert.equal(third.mods[0].id, 'id-2');
});

test('search handles HTTP 429 cleanly without caching', async () => {
  let calls = 0;
  const client = createModrinthClient({
    fetchFn: async () => {
      calls += 1;
      return mockJsonResponse({}, 429);
    }
  });

  const first = await client.search({ query: 'optifine', version: '1.12.2' });
  assert.equal(first.ok, false);
  assert.deepEqual(first.mods, []);
  assert.equal(first.warning, 'Modrinth rate-limited requests. Try again shortly.');

  await client.search({ query: 'optifine', version: '1.12.2' });
  assert.equal(calls, 2);
});

test('search respects canFetch() === false', async () => {
  let called = false;
  const client = createModrinthClient({
    canFetch: () => false,
    fetchFn: async () => {
      called = true;
      return mockJsonResponse({ hits: [] });
    }
  });

  const res = await client.search({ query: 'sodium', version: '1.21' });
  assert.equal(called, false);
  assert.equal(res.ok, false);
  assert.deepEqual(res.mods, []);
  assert.equal(res.warning, 'Modrinth search is paused while proxy is blocked.');
});

test('search never throws on network errors', async () => {
  const logs = [];
  const client = createModrinthClient({
    log: (...args) => logs.push(args),
    fetchFn: async () => {
      throw new Error('ECONNREFUSED');
    }
  });

  const res = await client.search({ query: 'lithium', version: '1.21' });
  assert.equal(res.ok, false);
  assert.deepEqual(res.mods, []);
  assert.equal(res.warning, 'Could not reach Modrinth.');
  assert.equal(logs.length, 1);
});

test('getDownloadUrl validates slug, accepts cdn.modrinth.com, and falls back to unfiltered versions', async () => {
  const seenUrls = [];
  const client = createModrinthClient({
    fetchFn: async url => {
      seenUrls.push(url);
      if (url.includes('game_versions=')) {
        return mockJsonResponse([]);
      }
      return mockJsonResponse([
        {
          version_number: '0.5.8',
          game_versions: ['1.20.4'],
          loaders: ['fabric'],
          files: [
            {
              filename: 'sodium-sources.jar',
              url: 'https://cdn.modrinth.com/data/AANobbMI/versions/1/sodium-sources.jar',
              primary: false
            },
            {
              filename: 'sodium-0.5.8.jar',
              url: 'https://cdn.modrinth.com/data/AANobbMI/versions/1/sodium-0.5.8.jar',
              primary: true
            }
          ]
        }
      ]);
    }
  });

  const badSlug = await client.getDownloadUrl('../etc/passwd', '1.12.2');
  assert.equal(badSlug.ok, false);
  assert.equal(seenUrls.length, 0);

  const res = await client.getDownloadUrl('sodium', '1.12.2');
  assert.equal(seenUrls.length, 2);
  assert.equal(res.ok, true);
  assert.equal(res.fileName, 'sodium-0.5.8.jar');
  assert.equal(
    res.downloadUrl,
    'https://cdn.modrinth.com/data/AANobbMI/versions/1/sodium-0.5.8.jar'
  );
  assert.equal(res.versionNumber, '0.5.8');
  assert.deepEqual(res.gameVersions, ['1.20.4']);
  assert.deepEqual(res.loaders, ['fabric']);
});

test('getDownloadUrl rejects non-Modrinth CDN URLs and non-HTTPS URLs', async () => {
  const client = createModrinthClient({
    fetchFn: async () => mockJsonResponse([
      {
        version_number: '1.0.0',
        game_versions: ['1.12.2'],
        loaders: ['forge'],
        files: [
          {
            filename: 'evil.jar',
            url: 'https://evil.example.com/evil.jar',
            primary: true
          },
          {
            filename: 'insecure.jar',
            url: 'http://cdn.modrinth.com/data/abc/insecure.jar',
            primary: false
          }
        ]
      }
    ])
  });

  const res = await client.getDownloadUrl('some-mod', '1.12.2');
  assert.equal(res.ok, false);
  assert.match(res.error, /CDN/i);
});
