import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { retryDelayMs } from '../../scripts/http-retry.mjs';

const defaultDirectory = fileURLToPath(new URL('../cache/http/', import.meta.url));

async function readEntry(path) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return null;
  }
}

async function saveEntry(path, entry) {
  const pending = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(pending, JSON.stringify(entry));
    await rename(pending, path);
  } finally {
    await rm(pending, { force: true });
  }
}

function isPrivate(headers) {
  return /(?:^|,)\s*(?:no-store|private)(?:[\s=,]|$)/iu.test(headers.get('cache-control') || '');
}

// Create one instance per ETL process to share the per-origin request queues.
export function createCachedFetcher({
  directory = defaultDirectory,
  minIntervalMs = 1000,
  fetchImpl = globalThis.fetch
} = {}) {
  if (!Number.isFinite(minIntervalMs) || minIntervalMs < 0) throw new RangeError('Invalid request interval');
  const origins = new Map();

  async function request(url, options) {
    const headers = new Headers(options.headers);
    const bypass = ['authorization', 'cookie', 'range', 'if-none-match', 'if-modified-since'].some(name => headers.has(name))
      || isPrivate(headers) || options.cache === 'no-store';
    const path = bypass ? null : join(directory, createHash('sha256')
      .update(JSON.stringify([url.href, [...headers]])).digest('hex') + '.json');
    const saved = path && await readEntry(path);
    const cachedHeaders = new Headers(saved?.headers);
    for (const [header, condition] of [['etag', 'if-none-match'], ['last-modified', 'if-modified-since']]) {
      if (cachedHeaders.has(header)) headers.set(condition, cachedHeaders.get(header));
    }

    const response = await fetchImpl(url, { ...options, headers });
    if (response.status === 304 && saved && (headers.has('if-none-match') || headers.has('if-modified-since'))) {
      // The validators and other response metadata can change on revalidation.
      for (const [key, value] of response.headers) cachedHeaders.set(key, value);
      if (isPrivate(cachedHeaders) || cachedHeaders.get('vary')?.includes('*') || cachedHeaders.has('set-cookie')) {
        await rm(path, { force: true });
      } else {
        await saveEntry(path, { ...saved, headers: [...cachedHeaders] });
      }
      return new Response(Buffer.from(saved.body, 'base64'), { status: 200, headers: cachedHeaders });
    }

    if (path && response.ok) {
      const cacheable = response.status === 200 && !isPrivate(response.headers)
        && !response.headers.get('vary')?.includes('*') && !response.headers.has('set-cookie')
        && (response.headers.has('etag') || response.headers.has('last-modified'));
      if (cacheable) {
        const body = Buffer.from(await response.clone().arrayBuffer()).toString('base64');
        await mkdir(directory, { recursive: true });
        await saveEntry(path, { body, headers: [...response.headers] });
      } else if (saved) {
        await rm(path, { force: true });
      }
    }
    return response;
  }

  return async (input, options = {}) => {
    if ((options.method ?? 'GET').toUpperCase() !== 'GET') throw new TypeError('The HTTP cache accepts GET requests only');
    const url = new URL(input);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new TypeError('The HTTP cache accepts HTTP and HTTPS URLs only');
    url.hash = '';
    if (!origins.has(url.origin)) origins.set(url.origin, { tail: Promise.resolve(), nextRequest: 0 });
    const origin = origins.get(url.origin);
    const result = origin.tail.then(async () => {
      const wait = origin.nextRequest - Date.now();
      if (wait > 0) await delay(wait, undefined, { signal: options.signal });
      options.signal?.throwIfAborted();
      origin.nextRequest = Date.now() + minIntervalMs;
      const response = await request(url, options);
      if (response.status === 429 || (response.status === 503 && response.headers.has('retry-after'))) {
        origin.nextRequest = Math.max(origin.nextRequest, Date.now() + retryDelayMs(response, 1));
      }
      return response;
    });
    origin.tail = result.catch(() => {});
    return result;
  };
}

export const fetchWithCache = createCachedFetcher();
