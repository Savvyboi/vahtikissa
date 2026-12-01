import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { SITE_URL } from '../seo.js';

export const freshnessFile = 'search-freshness.json';
const validDate = /^\d{4}-\d{2}-\d{2}$/u;
const validHash = /^[a-f0-9]{64}$/u;

export function searchFreshness(pages, previous, now) {
  const day = now.toISOString().slice(0, 10);
  const entries = {};
  for (const [path, content] of pages) {
    const hash = createHash('sha256').update(content).digest('hex');
    const recorded = Object.hasOwn(previous || {}, path) ? previous[path] : null;
    const lastmod = recorded?.hash === hash ? recorded.lastmod : previous && day;
    entries[path] = { hash, ...(validDate.test(lastmod) && lastmod <= day ? { lastmod } : {}) };
  }
  return { version: 1, entries };
}

function parseState(body) {
  const state = JSON.parse(body);
  if (state?.version !== 1 || !state.entries || typeof state.entries !== 'object' || Array.isArray(state.entries)) {
    throw new Error('Invalid search freshness file');
  }
  return Object.fromEntries(Object.entries(state.entries).filter(([, entry]) => validHash.test(entry?.hash)));
}

export async function readSearchFreshness(localFile, { published = false } = {}) {
  try {
    if (!published) return parseState(await readFile(localFile, 'utf8'));
    const url = new URL(freshnessFile, SITE_URL);
    url.searchParams.set('build', String(Date.now()));
    const response = await fetch(url, { signal: AbortSignal.timeout(8000), cache: 'no-store' });
    if (response.status === 404) return {};
    if (!response.ok) throw new Error(`Search freshness request returned HTTP ${response.status}`);
    return parseState(await response.text());
  } catch (error) {
    if (!published && error.code === 'ENOENT') return {};
    // Keep serving the pages if the previous state is unavailable. Omit dates we cannot verify.
    console.warn('Search freshness unavailable. Sitemap dates will be omitted for this build.');
    return null;
  }
}
