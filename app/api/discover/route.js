import {presets, target, fail} from '../../../lib/core.js';
import {buildSearchQuery, countryName, normalizeCountryCode} from '../../../lib/location.js';

export const maxDuration = 60;

export async function POST(req) {
  try {
    const {platform, location = '', country = 'us', query = '', pages = 1} = await req.json();
    if (!presets[platform]) throw Error('Invalid platform');
    const countryCode = normalizeCountryCode(country);
    if (!countryCode) throw Error('Country must be a valid two-letter country code');
    const pageCount = Number(pages);
    if (!Number.isInteger(pageCount) || pageCount < 1 || pageCount > 10) {
      throw Error('Number of pages must be between 1 and 10');
    }
    if (typeof location !== 'string' || location.length > 120) throw Error('State / city must be 120 characters or fewer');
    if (typeof query !== 'string' || query.length > 200) throw Error('Custom query must be 200 characters or fewer');
    if (!process.env.SERPER_API_KEY) throw Error('Missing SERPER_API_KEY');

    const terms = query.trim() ? [query.trim()] : presets[platform];
    const tasks = terms.flatMap(term => Array.from({length: pageCount}, (_, index) => ({term, page: index + 1})));
    const resultPages = Array(tasks.length);
    let cursor = 0;
    const workers = Array.from({length: Math.min(5, tasks.length)}, async () => {
      while (cursor < tasks.length) {
        const index = cursor++;
        const task = tasks[index];
        const response = await fetch('https://google.serper.dev/search', {
          method: 'POST',
          headers: {'X-API-KEY': process.env.SERPER_API_KEY, 'Content-Type': 'application/json'},
          body: JSON.stringify({
            q: buildSearchQuery(platform, task.term, location.trim(), countryCode),
            gl: countryCode.toLowerCase(),
            num: 10,
            page: task.page,
          }),
          signal: AbortSignal.timeout(12000),
        });
        if (!response.ok) throw Error('Search API returned ' + response.status);
        resultPages[index] = (await response.json()).organic || [];
      }
    });
    await Promise.all(workers);

    const found = new Map();
    for (const result of resultPages.flat()) {
      try {
        const url = target(result.link);
        found.set(url.origin, {url: url.origin, name: result.title, snippet: result.snippet});
      } catch {
        // Ignore results outside the supported platform domains.
      }
    }
    return Response.json({
      country: countryName(countryCode),
      pages: pageCount,
      results: [...found.values()],
    });
  } catch (error) {
    return fail(error);
  }
}
