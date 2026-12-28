import * as cheerio from 'cheerio';

const displayNames = new Intl.DisplayNames(['en'], {type: 'region'});
const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const countryAliases = new Map([
  ['us', 'US'], ['usa', 'US'], ['u s a', 'US'], ['united states', 'US'], ['united states of america', 'US'],
  ['uk', 'GB'], ['u k', 'GB'], ['great britain', 'GB'], ['britain', 'GB'], ['england', 'GB'],
  ['uae', 'AE'], ['south korea', 'KR'], ['north korea', 'KP'], ['russia', 'RU'],
]);

const countryNameMap = new Map();
for (let first = 65; first <= 90; first++) {
  for (let second = 65; second <= 90; second++) {
    const code = String.fromCharCode(first, second);
    const name = displayNames.of(code);
    if (name && name !== code) countryNameMap.set(normalize(name), code);
  }
}
for (const [alias, code] of countryAliases) countryNameMap.set(normalize(alias), code);

const usStates = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
  CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho',
  IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
  ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota',
  MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada',
  NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
  PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota',
  TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia',
  WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', DC: 'District of Columbia',
};
const usStateNames = new Map(Object.entries(usStates).map(([code, name]) => [normalize(name), name]));
const usStateCodes = new Map(Object.keys(usStates).map(code => [code.toLowerCase(), usStates[code]]));

const callingCodes = [
  '1', '7', '20', '27', '30', '31', '32', '33', '34', '36', '39', '40', '41', '43', '44', '45', '46', '47',
  '48', '49', '51', '52', '53', '54', '55', '56', '57', '58', '60', '61', '62', '63', '64', '65', '66',
  '81', '82', '84', '86', '90', '91', '92', '93', '94', '95', '98', '211', '212', '213', '216', '218',
  '220', '221', '222', '223', '224', '225', '226', '227', '228', '229', '230', '231', '232', '233', '234',
  '235', '236', '237', '238', '239', '240', '241', '242', '243', '244', '245', '246', '248', '249', '250',
  '251', '252', '253', '254', '255', '256', '257', '258', '260', '261', '262', '263', '264', '265', '266',
  '267', '268', '269', '290', '291', '297', '298', '299', '350', '351', '352', '353', '354', '355', '356',
  '357', '358', '359', '370', '371', '372', '373', '374', '375', '376', '377', '378', '380', '381', '382',
  '383', '385', '386', '387', '389', '420', '421', '423', '500', '501', '502', '503', '504', '505', '506',
  '507', '508', '509', '590', '591', '592', '593', '594', '595', '596', '597', '598', '599', '670', '672',
  '673', '674', '675', '676', '677', '678', '679', '680', '681', '682', '683', '685', '686', '687', '688',
  '689', '690', '691', '692', '800', '808', '850', '852', '853', '855', '856', '870', '878', '880', '881',
  '882', '883', '886', '888', '960', '961', '962', '963', '964', '965', '966', '967', '968', '970', '971',
  '972', '973', '974', '975', '976', '977', '979', '991', '992', '993', '994', '995', '996', '998',
].sort((a, b) => b.length - a.length);

export function normalizeCountryCode(value) {
  const raw = String(value || '').trim();
  const alias = countryAliases.get(normalize(raw));
  if (alias) return alias;
  if (/^[a-z]{2}$/i.test(raw)) {
    const code = raw.toUpperCase();
    return countryNameMap.has(normalize(displayNames.of(code))) ? code : null;
  }
  return countryNameMap.get(normalize(raw)) || null;
}

export function countryName(code) {
  return displayNames.of(String(code || '').toUpperCase());
}

function countryFromAddress(address) {
  const explicit = address.address_country;
  const explicitCode = normalizeCountryCode(explicit);
  if (explicitCode) return {code: explicitCode, name: countryName(explicitCode)};
  const searchable = normalize([explicit, address.address_line, address.street_address].filter(Boolean).join(' '));
  for (const [name, code] of countryNameMap) {
    if (name.length > 2 && (` ${searchable} `).includes(` ${name} `)) return {code, name: countryName(code)};
  }
  return null;
}

function canonicalState(value) {
  const text = normalize(value);
  return usStateNames.get(text) || usStateCodes.get(text) || '';
}

function extractUsRegion(address) {
  const parts = [address.address_region, address.address_line, address.street_address].filter(Boolean).flatMap(value => String(value).split(','));
  for (const part of parts) {
    const candidate = normalize(part).replace(/\b\d{5}(?:\s\d{4})?\b/g, '').trim();
    const fullState = canonicalState(candidate);
    if (fullState) return fullState;
    const words = candidate.split(' ');
    for (let index = words.length - 1; index >= 0; index--) {
      const state = canonicalState(words[index]);
      if (state && words[index].length === 2) return state;
    }
  }
  return canonicalState(address.address_region);
}

function inferCity(address) {
  if (address.address_locality) return address.address_locality;
  const parts = [address.address_line, address.street_address]
    .filter(Boolean)
    .flatMap(value => String(value).split(','))
    .map(part => part.trim());
  const stateIndex = parts.findIndex(part => {
    const withoutPostal = normalize(part).replace(/\b\d{5}(?:\s\d{4})?\b/g, '').trim();
    return Boolean(canonicalState(withoutPostal));
  });
  return stateIndex > 0 ? parts[stateIndex - 1] : '';
}

function cleanAddress(value = {}) {
  const countryValue = typeof value.addressCountry === 'object'
    ? value.addressCountry.name || value.addressCountry['@id'] || ''
    : value.addressCountry || '';
  return {
    street_address: String(value.streetAddress || value.street_address || '').trim(),
    address_locality: String(value.addressLocality || value.address_locality || '').trim(),
    address_region: String(value.addressRegion || value.address_region || '').trim(),
    postal_code: String(value.postalCode || value.postal_code || '').trim(),
    address_country: String(countryValue).trim(),
    address_line: String(value.addressLine || value.address_line || '').trim(),
    latitude: value.geo?.latitude ?? value.latitude ?? null,
    longitude: value.geo?.longitude ?? value.longitude ?? null,
  };
}

function addressTextFromElement($, node) {
  const $element = $(node);
  const values = {};
  $element.find('[itemprop]').addBack('[itemprop]').each((_, node) => {
    const item = $(node);
    const key = item.attr('itemprop');
    const value = item.attr('content') || item.attr('href') || item.text();
    if (key && value?.trim()) values[key] = value.trim();
  });
  return cleanAddress({...values, addressLine: $element.text().replace(/\s+/g, ' ').trim()});
}

export function extractLocationData(html) {
  const $ = cheerio.load(html);
  const addresses = [];
  const addAddress = address => {
    const cleaned = cleanAddress(address);
    if (Object.values(cleaned).some(value => value !== '' && value !== null)) addresses.push(cleaned);
  };

  const visitStructured = value => {
    if (Array.isArray(value)) {
      value.forEach(visitStructured);
      return;
    }
    if (!value || typeof value !== 'object') return;
    if (value.address) {
      for (const address of Array.isArray(value.address) ? value.address : [value.address]) {
        if (typeof address === 'string') addAddress({addressLine: address});
        else addAddress({...address, geo: value.geo || address.geo});
      }
    } else if (String(value['@type'] || '').includes('PostalAddress')) {
      addAddress(value);
    }
    for (const [key, nested] of Object.entries(value)) {
      if (key !== 'address') visitStructured(nested);
    }
  };

  $('script[type="application/ld+json"]').each((_, node) => {
    try {
      visitStructured(JSON.parse($(node).contents().text()));
    } catch {
      // Invalid JSON-LD is ignored; visible address markup is still collected below.
    }
  });

  $('address').each((_, node) => addAddress(addressTextFromElement($, node)));

  const metaAddress = {};
  $('meta[name], meta[property]').each((_, node) => {
    const key = String($(node).attr('name') || $(node).attr('property') || '').toLowerCase().trim();
    const content = $(node).attr('content') || '';
    if (!content) return;
    if (['address', 'og:street-address', 'street-address'].includes(key)) metaAddress.streetAddress = content;
    if (['og:locality', 'locality', 'geo:placename'].includes(key)) metaAddress.addressLocality = content;
    if (['og:region', 'region', 'geo:region'].includes(key)) metaAddress.addressRegion = content;
    if (['og:country-name', 'country-name', 'address-country', 'addresscountry'].includes(key)) metaAddress.addressCountry = content;
  });
  if (Object.keys(metaAddress).length) addAddress(metaAddress);

  const derived = addresses.map(address => {
    const country = countryFromAddress(address);
    let state = address.address_region;
    const usState = extractUsRegion(address);
    if (usState) state = usState;
    let countryCode = country?.code || '';
    if (!countryCode && usState) countryCode = 'US';
    const city = inferCity(address);
    return {...address, country: country?.name || (countryCode ? countryName(countryCode) : address.address_country), country_code: countryCode, state, city};
  });

  return {
    addresses: derived,
    country: derived.find(address => address.country)?.country || '',
    country_code: derived.find(address => address.country_code)?.country_code || '',
    state: derived.find(address => address.state)?.state || '',
    city: derived.find(address => address.city)?.city || '',
  };
}

export function extractPhoneCountryCode(phone) {
  const digits = String(phone || '').replace(/[^\d+]/g, '');
  if (!digits.startsWith('+')) return '';
  const number = digits.slice(1);
  const code = callingCodes.find(candidate => number.startsWith(candidate));
  return code ? `+${code}` : '';
}

function requestedRegions(location, countryCode) {
  const parts = String(location || '').split(',').map(part => part.trim()).filter(Boolean);
  if (countryCode === 'US') {
    const states = parts.map(canonicalState).filter(Boolean);
    const cities = parts.filter(part => !canonicalState(part));
    return {states: [...new Set(states)], cities};
  }
  return {states: [], cities: parts};
}

function textMatches(value, expected) {
  return normalize(value) === normalize(expected);
}

export function verifyLocation(locationData, selectedCountry, selectedLocation = '') {
  const expectedCountry = normalizeCountryCode(selectedCountry);
  if (!expectedCountry) throw new Error('Country must be a valid two-letter country code');
  const addresses = locationData?.addresses || [];
  const observedCountries = addresses.map(address => address.country_code).filter(Boolean);
  if (observedCountries.some(code => code !== expectedCountry)) {
    return {status: 'outside_country', reason: 'Confirmed business address is outside the selected country'};
  }
  const matchingCountryAddresses = addresses.filter(address => address.country_code === expectedCountry);
  if (!matchingCountryAddresses.length) {
    return {status: 'unverified', reason: 'Business country could not be confirmed from an address'};
  }

  const requested = requestedRegions(selectedLocation, expectedCountry);
  if (!requested.states.length && !requested.cities.length) {
    return {status: 'verified', reason: 'Business address country matches the selected country'};
  }

  let hasConfirmedMismatch = false;
  for (const address of matchingCountryAddresses) {
    const state = expectedCountry === 'US' ? canonicalState(address.state) : normalize(address.state);
    const city = normalize(address.city);
    const stateMatches = requested.states.every(value => state && textMatches(state, value));
    const cityMatches = requested.cities.every(value =>
      city && textMatches(city, value) || state && textMatches(state, value));
    if (stateMatches && cityMatches) return {status: 'verified', reason: 'Business address matches the selected country and region'};
    const stateMismatch = requested.states.some(value => state && !textMatches(state, value));
    const cityMismatch = requested.cities.some(value => {
      const matches = city && textMatches(city, value) || expectedCountry !== 'US' && state && textMatches(state, value);
      const comparable = city || expectedCountry !== 'US' && state;
      return comparable && !matches;
    });
    if (stateMismatch || cityMismatch) hasConfirmedMismatch = true;
  }
  if (hasConfirmedMismatch) {
    return {status: 'outside_state', reason: 'Confirmed business address is outside the selected state or city'};
  }
  return {status: 'unverified', reason: 'Business country is confirmed, but the selected state or city could not be verified'};
}

export function buildSearchQuery(platform, term, location, selectedCountry) {
  const region = [location, countryName(selectedCountry)].filter(Boolean).join(' ');
  return `site:${platform} (${term}) ${region}`.trim();
}
