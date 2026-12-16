import { setTimeout as sleep } from 'node:timers/promises';
import { retryDelayMs } from './http-retry.mjs';

export async function europarl(path) {
  const url = new URL(path, 'https://data.europarl.europa.eu/api/v2/');
  url.searchParams.set('format', 'application/ld+json');
  url.searchParams.set('limit', '1000');
  for (let attempt = 1; ; attempt++) {
    let response;
    try {
      response = await fetch(url, {
        headers: { 'User-Agent': 'Vahtikissa/1.0 (https://vahtikissa.fi/)' },
        signal: AbortSignal.timeout(90000)
      });
      // Sittings with no decisions (e.g. debate-only days) have no resource.
      if ([404, 204].includes(response.status) && path.endsWith('/decisions')) return [];
      if (response.status === 204 && path.startsWith('speeches?')) return [];
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const { data, meta } = await response.json();
      if (!Array.isArray(data) || data.length >= 1000 || meta?.total > data.length)
        throw new Error('Incomplete response');
      return data;
    } catch (error) {
      if (attempt >= (response?.status === 429 ? 6 : 3)) throw new Error(path + ' — ' + error.message, { cause: error });
      await sleep(retryDelayMs(response, attempt));
    }
  }
}
