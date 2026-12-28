import test from 'node:test';
import assert from 'node:assert/strict';
import {POST} from './route.js';

test('queries every requested page with the selected country and location', async () => {
  const originalFetch = globalThis.fetch;
  const originalApiKey = process.env.SERPER_API_KEY;
  const calls = [];
  process.env.SERPER_API_KEY = 'test-key';
  globalThis.fetch = async (_, options) => {
    const body = JSON.parse(options.body);
    calls.push(body);
    return new Response(JSON.stringify({
      organic: [{link: 'https://business.builtwithrocket.new/home', title: 'Business'}],
    }), {status: 200, headers: {'Content-Type': 'application/json'}});
  };

  try {
    const request = new Request('http://localhost/api/discover', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        platform: 'builtwithrocket.new',
        country: 'US',
        location: 'Austin, Texas',
        query: 'plumber',
        pages: 2,
      }),
    });
    const response = await POST(request);
    const result = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(calls.map(call => call.page), [1, 2]);
    assert.ok(calls.every(call => call.gl === 'us'));
    assert.ok(calls.every(call => call.q.includes('Austin, Texas United States')));
    assert.equal(result.results.length, 1);
    assert.equal(result.pages, 2);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalApiKey === undefined) delete process.env.SERPER_API_KEY;
    else process.env.SERPER_API_KEY = originalApiKey;
  }
});
