import * as cheerio from 'cheerio';
import {target, db, fail} from '../../../lib/core';
import {extractLocationData, extractPhoneCountryCode, normalizeCountryCode, verifyLocation} from '../../../lib/location';

export const maxDuration = 60;

async function get(url) {
  target(url);
  const response = await fetch(url, {
    redirect: 'manual',
    signal: AbortSignal.timeout(8000),
    headers: {'User-Agent': 'LeadRescueBot/1.0'},
  });
  if (!response.ok) throw Error('HTTP ' + response.status);
  const reader = response.body.getReader();
  let size = 0;
  const chunks = [];
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    size += value.length;
    if (size > 1500000) {
      await reader.cancel();
      throw Error('Page too large');
    }
    chunks.push(Buffer.from(value));
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function POST(req) {
  try {
    const {url, country = 'us', location = ''} = await req.json();
    const selectedCountry = normalizeCountryCode(country);
    if (!selectedCountry) throw Error('Country must be a valid two-letter country code');
    if (typeof location !== 'string' || location.length > 120) throw Error('State / city must be 120 characters or fewer');

    const parsedUrl = target(url);
    const root = parsedUrl.origin;
    let robots = '';
    try {
      robots = await get(root + '/robots.txt');
    } catch (error) {
      if (error.message !== 'HTTP 404') throw Error('Cannot verify robots.txt: ' + error.message);
    }
    if (/^[ \t]*disallow\s*:\s*\S/im.test(robots)) throw Error('Robots restrictions present; manual review required');

    const html = await get(root);
    const $ = cheerio.load(html);
    const name = $('title').text().trim() || $('h1').first().text().trim() || parsedUrl.hostname;
    const emails = new Set();
    const phones = new Set();
    const socials = new Set();
    const addresses = [];
    let content = '';

    function collect(document) {
      const locationData = extractLocationData(document);
      addresses.push(...locationData.addresses);
      const page = cheerio.load(document);
      page('script,style,noscript').remove();
      const text = page('body').text();
      content += ' ' + text;
      for (const email of text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi) || []) emails.add(email.toLowerCase());
      page('a[href]').each((_, anchor) => {
        const href = page(anchor).attr('href') || '';
        if (href.startsWith('mailto:')) emails.add(href.slice(7).split('?')[0].toLowerCase());
        if (href.startsWith('tel:')) phones.add(href.slice(4).split('?')[0]);
        if (/^https:\/\/(www\.)?(facebook|instagram|linkedin|tiktok)\.com\//i.test(href)) socials.add(href);
      });
      for (const phone of text.match(/\+\d[\d\s().-]{6,}\d/g) || []) phones.add(phone.trim());
      for (const phone of text.match(/(?:\(?\d{3}\)?[ .-])\d{3}[ .-]\d{4}\b/g) || []) phones.add(phone);
    }

    collect(html);
    const contactLinks = new Set();
    $('a[href]').each((_, anchor) => {
      try {
        const link = new URL($(anchor).attr('href'), root);
        if (link.origin === root && /contact|about/i.test(link.pathname)) contactLinks.add(link.origin + link.pathname);
      } catch {
        // Ignore malformed page links.
      }
    });
    for (const link of [...contactLinks].slice(0, 2)) {
      try {
        collect(await get(link));
      } catch {
        // The home page remains usable if an optional contact page cannot be fetched.
      }
    }

    const locationData = {
      addresses: [...new Map(addresses.map(address => [JSON.stringify(address), address])).values()],
    };
    const firstLocatedAddress = locationData.addresses.find(address => address.country_code)
      || locationData.addresses.find(address => address.country || address.state || address.city)
      || {};
    locationData.country = firstLocatedAddress.country || '';
    locationData.country_code = firstLocatedAddress.country_code || '';
    locationData.state = firstLocatedAddress.state || '';
    locationData.city = firstLocatedAddress.city || '';
    const verification = verifyLocation(locationData, selectedCountry, location.trim());
    if (verification.status === 'outside_country' || verification.status === 'outside_state') {
      return Response.json({
        excluded: true,
        location_verification: verification.status,
        reason: verification.reason,
      });
    }

    const demo = /lorem ipsum|sample business|your business name|coming soon/i.test(content);
    const commerce = /add to cart|checkout|payment gateway/i.test(content);
    const contact = emails.size + phones.size > 0;
    const status = verification.status !== 'verified' ? 'review' : demo ? 'skip' : contact && !commerce ? 'candidate' : 'review';
    const reason = verification.status !== 'verified'
      ? 'Location Unverified: ' + verification.reason
      : demo
        ? 'Possible placeholder content'
        : commerce
          ? 'Possible commerce; inspect manually'
          : contact
            ? 'Public contact found; verify business activity and migration status'
            : 'No contact found';

    const row = {
      url: root,
      platform: parsedUrl.hostname.endsWith('.created.app') ? 'created.app' : 'builtwithrocket.new',
      name,
      emails: [...emails],
      phones: [...phones],
      phone_country_codes: [...new Set([...phones].map(extractPhoneCountryCode).filter(Boolean))],
      socials: [...socials],
      country: locationData.country || null,
      country_code: locationData.country_code || null,
      state: locationData.state || null,
      city: locationData.city || null,
      location_verification: verification.status,
      location_data: locationData,
      status,
      reason,
      updated_at: new Date().toISOString(),
    };
    const {data, error} = await db().from('leads').upsert(row, {onConflict: 'url'}).select().single();
    if (error) throw error;
    return Response.json(data);
  } catch (error) {
    return fail(error);
  }
}
