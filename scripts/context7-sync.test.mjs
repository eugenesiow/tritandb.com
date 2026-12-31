import { test } from 'node:test';
import assert from 'node:assert/strict';
import { syncContext7 } from './context7-sync.mjs';

const feed = '# TritanDB\n\nWebsite revision: `current`.\n\n- [Node.js](https://tritandb.com/docs/node.md)';
const response = value => ({ ok: true, status: 200, text: async () => value, json: async () => value });

test('missing credentials do not make network requests or claim indexing succeeded', async () => {
  const result = await syncContext7({ fetchImpl: () => { throw new Error('Unexpected request'); } });
  assert.equal(result.status, 'not-configured');
});

test('a stale production revision prevents registration and credential transmission', async () => {
  const requests = [];
  await assert.rejects(syncContext7({ apiKey: 'test-key', expectedRevision: 'new', fetchImpl: async (url, options) => {
    requests.push({ url, options });
    return response(feed);
  } }), /stale deployment/);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].options.headers.Authorization, undefined);
});

test('registration submits the rendered llms.txt feed and uses the returned library ID', async () => {
  const requests = [];
  const result = await syncContext7({ apiKey: 'test-key', expectedRevision: 'current', fetchImpl: async (url, options) => {
    requests.push({ url, options });
    return response(requests.length === 1 ? feed : { libraryName: '/llmstxt/tritandb' });
  } });
  assert.equal(result.status, 'submitted');
  assert.equal(result.libraryId, '/llmstxt/tritandb');
  assert.equal(requests[1].url, 'https://context7.com/api/v2/add/llmstxt');
  assert.deepEqual(JSON.parse(requests[1].options.body), { llmstxtUrl: 'https://tritandb.com/llms.txt' });
  assert.equal(requests[1].options.headers.Authorization, 'Bearer test-key');
});

test('an existing library is refreshed after checking the live feed', async () => {
  const requests = [];
  const result = await syncContext7({ apiKey: 'test-key', libraryId: '/llmstxt/tritandb', expectedRevision: 'current', fetchImpl: async (url, options) => {
    requests.push({ url, options });
    return response(requests.length === 1 ? feed : { message: 'Refresh started' });
  } });
  assert.equal(result.status, 'refresh-started');
  assert.equal(requests[1].url, 'https://context7.com/api/v1/refresh');
  assert.deepEqual(JSON.parse(requests[1].options.body), { libraryName: '/llmstxt/tritandb' });
});

test('Context7 authorization failures are reported without echoing response secrets', async () => {
  const apiKey = 'test-secret';
  await assert.rejects(syncContext7({ apiKey, libraryId: '/llmstxt/tritandb', fetchImpl: async url => {
    if (url.startsWith('https://tritandb.com/')) return response(feed);
    return { ok: false, status: 403, json: async () => ({ error: 'write_access_required', message: apiKey }) };
  } }), error => /403/.test(error.message) && !error.message.includes(apiKey));
});
