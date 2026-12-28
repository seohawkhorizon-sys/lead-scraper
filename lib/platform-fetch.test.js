import test from 'node:test';
import assert from 'node:assert/strict';
import {getPlatformPage} from './platform-fetch.js';

test('follows HTTPS redirects within the original platform domain', async () => {
  const requestedUrls = [];
  const page = await getPlatformPage('https://demo.app.builtwithrocket.new/start', async url => {
    requestedUrls.push(url);
    if (requestedUrls.length === 1) {
      return new Response(null, {status: 307, headers: {location: '/business'}});
    }
    return new Response('<title>Business</title>', {status: 200});
  });

  assert.equal(requestedUrls.length, 2);
  assert.equal(page.url, 'https://demo.app.builtwithrocket.new/business');
  assert.equal(page.html, '<title>Business</title>');
});

test('rejects redirects outside the original platform domain', async () => {
  await assert.rejects(
    getPlatformPage('https://demo.app.builtwithrocket.new/', async () =>
      new Response(null, {status: 307, headers: {location: 'https://untrusted.example/'}})),
    /Redirect left the supported HTTPS platform domain/,
  );
});

test('keeps rate limits explicit instead of treating them as successful scans', async () => {
  await assert.rejects(
    getPlatformPage('https://demo.app.builtwithrocket.new/robots.txt', async () =>
      new Response('rate limited', {status: 429})),
    /HTTP 429/,
  );
});
