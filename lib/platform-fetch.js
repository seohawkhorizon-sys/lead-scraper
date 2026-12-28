import {domains, target} from './core.js';

const redirectStatuses = new Set([301, 302, 303, 307, 308]);

function validateRedirect(location, base, platformDomain) {
  const destination = new URL(location, base);
  if (
    destination.protocol !== 'https:'
    || destination.username
    || destination.password
    || destination.port
    || (destination.hostname !== platformDomain && !destination.hostname.endsWith('.' + platformDomain))
  ) {
    throw Error('Redirect left the supported HTTPS platform domain');
  }
  return destination;
}

export async function getPlatformPage(rawUrl, fetcher = fetch) {
  const initialUrl = target(rawUrl);
  const platformDomain = domains.find(domain => initialUrl.hostname.endsWith('.' + domain));
  let currentUrl = initialUrl;

  for (let redirects = 0; ; redirects++) {
    const response = await fetcher(currentUrl.href, {
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: {'User-Agent': 'LeadRescueBot/1.0'},
    });

    if (redirectStatuses.has(response.status)) {
      if (redirects >= 5) throw Error('Too many redirects');
      const location = response.headers.get('location');
      if (!location) throw Error(`HTTP ${response.status} without a redirect location`);
      await response.body?.cancel();
      currentUrl = validateRedirect(location, currentUrl, platformDomain);
      continue;
    }

    if (!response.ok) throw Error('HTTP ' + response.status);
    const reader = response.body?.getReader();
    if (!reader) return {html: '', url: currentUrl.href};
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
    return {html: Buffer.concat(chunks).toString('utf8'), url: currentUrl.href};
  }
}
