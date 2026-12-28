import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSearchQuery,
  extractLocationData,
  extractPhoneCountryCode,
  normalizeCountryCode,
  verifyLocation,
} from './location.js';

const texasAddress = {
  addresses: [{
    country: 'United States',
    country_code: 'US',
    state: 'Texas',
    city: 'Austin',
    address_line: '',
    street_address: '123 Main St',
  }],
};

test('normalizes country names and country codes', () => {
  assert.equal(normalizeCountryCode('us'), 'US');
  assert.equal(normalizeCountryCode('United States'), 'US');
  assert.equal(normalizeCountryCode('UK'), 'GB');
  assert.equal(normalizeCountryCode('not-a-country'), null);
});

test('includes selected country and state or city in search query', () => {
  const query = buildSearchQuery('builtwithrocket.new', '"book now"', 'Austin, Texas', 'US');
  assert.match(query, /Austin, Texas United States/);
  assert.match(query, /site:builtwithrocket\.new/);
});

test('extracts structured postal address and geo coordinates', () => {
  const html = `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    address: {
      '@type': 'PostalAddress',
      streetAddress: '123 Main St',
      addressLocality: 'Austin',
      addressRegion: 'TX',
      postalCode: '78701',
      addressCountry: 'US',
    },
    geo: {latitude: 30.2672, longitude: -97.7431},
  })}</script>`;
  const result = extractLocationData(html);
  assert.equal(result.country_code, 'US');
  assert.equal(result.state, 'Texas');
  assert.equal(result.city, 'Austin');
  assert.equal(result.addresses[0].latitude, 30.2672);
  assert.equal(result.addresses[0].longitude, -97.7431);
});

test('extracts location from visible address markup when structured JSON-LD is absent', () => {
  const result = extractLocationData('<address>123 Main St, Austin, TX 78701, USA</address>');
  assert.equal(result.country_code, 'US');
  assert.equal(result.state, 'Texas');
  assert.equal(result.city, 'Austin');
});

test('extracts country, region, and city from location meta tags', () => {
  const result = extractLocationData(
    '<meta property="og:locality" content="Toronto"><meta property="og:region" content="Ontario"><meta property="og:country-name" content="Canada">',
  );
  assert.equal(result.country_code, 'CA');
  assert.equal(result.state, 'Ontario');
  assert.equal(result.city, 'Toronto');
});

test('verifies matching country and state/city and rejects confirmed mismatches', () => {
  assert.equal(verifyLocation(texasAddress, 'US', 'Austin, TX').status, 'verified');
  assert.equal(verifyLocation(texasAddress, 'US', 'Dallas, Texas').status, 'outside_state');
  assert.equal(verifyLocation(texasAddress, 'CA', '').status, 'outside_country');
  assert.equal(verifyLocation({
    addresses: [{country_code: 'CA', state: 'Ontario', city: 'Toronto'}],
  }, 'CA', 'Ontario').status, 'verified');
  assert.equal(verifyLocation({
    addresses: [{country_code: 'US', state: 'Texas', city: ''}],
  }, 'US', 'Austin').status, 'unverified');
});

test('does not treat an unknown address or phone prefix as location proof', () => {
  assert.equal(verifyLocation({addresses: []}, 'US', 'Texas').status, 'unverified');
  assert.equal(verifyLocation({
    addresses: [{country_code: 'US', country: 'United States'}],
  }, 'US', 'Texas').status, 'unverified');
  assert.equal(extractPhoneCountryCode('+1 (512) 555-0100'), '+1');
  assert.equal(extractPhoneCountryCode('512-555-0100'), '');
});
