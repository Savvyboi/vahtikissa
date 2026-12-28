import { randomUUID } from 'node:crypto';
import { readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { adapters, noticeContentHash, reviewedSources } from './political-ads-sources.mjs';
import { reviewedNotice } from './political-ads-reviewed.mjs';
import { normalizePublishedAds, politicalAdsSnapshot, publicNotice, publicNoticeHash } from './political-ads-public.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const statePath = 'data/political-ads-source.json';
const publicPath = 'data/political-ads.json';
const publishedUrl = 'https://vahtikissa.fi/data/political-ads.json';
const officialAdapters = adapters.filter(adapter => adapter.source.slug === 'eu_repository');
const emptyState = () => ({ version: 1, sources: {} });
const requestSlots = new Map();
const contentTypes = { html: 'text/html', json: 'application/json', pdf: 'application/pdf', image: 'image/png' };

async function publisherRequest(url, { format, jsonBody, session }) {
  const origin = new URL(url).origin;
  const now = Date.now();
  const slot = Math.max(now, requestSlots.get(origin) || now);
  requestSlots.set(origin, slot + 175);
  if (slot > now) await delay(slot - now);
  const headers = { Accept: contentTypes[format], 'User-Agent': 'Vahtikissa/1.0 (+https://vahtikissa.fi/)' };
  if (jsonBody) headers['Content-Type'] = contentTypes.json;
  if (session) {
    if (new URL(session.page).origin !== origin) throw new Error('Public search session cannot cross publisher origins');
    if (session.cookies.size) headers.Cookie = [...session.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    if (jsonBody) {
      headers.Origin = origin;
      headers.Referer = session.page;
      headers['X-Requested-With'] = 'XMLHttpRequest';
      const token = session.cookies.get('XSRF-TOKEN');
      if (token) headers['X-XSRF-TOKEN'] = decodeURIComponent(token);
    }
  }
  const response = await fetch(url, {
    redirect: 'error', signal: AbortSignal.timeout(20_000), headers,
    ...(jsonBody ? { method: 'POST', body: JSON.stringify(jsonBody) } : {})
  });
  if (session) {
    for (const header of response.headers.getSetCookie()) {
      const cookie = /^(POLITICAL_JSESSIONID|XSRF-TOKEN)=([^;]*)/u.exec(header);
      if (cookie) session.cookies.set(cookie[1], cookie[2]);
    }
  }
  return response;
}

async function readResponse(response, format, sizeLimit) {
  const type = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase();
  if (type !== contentTypes[format] && !(format === 'pdf' && type === 'application/octet-stream')) {
    await response.body?.cancel();
    throw new Error(`Expected ${format.toUpperCase()} from publisher`);
  }
  const binary = format === 'pdf' || format === 'image';
  const maximum = sizeLimit ?? (binary ? 16_000_000 : 8_000_000);
  if (Number(response.headers.get('Content-Length')) > maximum) {
    await response.body?.cancel();
    throw new Error('Publisher response exceeds the size limit');
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.byteLength;
    if (length > maximum) throw new Error('Publisher response exceeds the size limit');
    chunks.push(chunk);
  }
  const data = Buffer.concat(chunks, length);
  if (binary) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  const text = data.toString('utf8');
  return format === 'json' ? JSON.parse(text) : text;
}

async function fetchPage(url, { format = 'html', jsonBody, session } = {}) {
  if (!Object.hasOwn(contentTypes, format)) throw new Error('Unsupported publisher response format');
  for (let attempt = 0; ; attempt++) {
    let response;
    try {
      response = await publisherRequest(url, { format, jsonBody, session });
    } catch (error) {
      if (attempt === 2) throw error;
    }
    if (response?.ok) return readResponse(response, format);
    if (response) {
      await response.body?.cancel();
      if (attempt === 2 || (response.status !== 429 && response.status < 500)) throw new Error(`Publisher returned HTTP ${response.status}`);
    }
    const retryAfter = response?.headers.get('Retry-After');
    const wait = retryAfter && (/^\d+$/u.test(retryAfter) ? Number(retryAfter) * 1000 : Date.parse(retryAfter) - Date.now());
    if (wait > 10_000) throw new Error('Publisher asked to retry later');
    await delay(Math.max(wait || 0, 1000 * (attempt + 1)));
  }
}

async function readState(directory) {
  const path = resolve(directory, statePath);
  let actual;
  try {
    actual = await realpath(path);
  } catch (error) {
    if (error.code === 'ENOENT') return emptyState();
    throw error;
  }
  if (actual !== path) throw new Error('Linked political ads source state');
  const state = JSON.parse(await readFile(actual, 'utf8'));
  if (state.version !== 1 || !state.sources || Array.isArray(state.sources)) throw new Error('Invalid political ads source state');
  return state;
}

export function updateSource(adapter, previous, rows, checkedAt) {
  const before = new Map((previous?.records || []).map(record => [record.notice.id, record]));
  const records = new Map();
  const changes = [];
  for (const raw of rows) {
    const notice = publicNotice(adapter.parseNotice(raw));
    const contentHash = publicNoticeHash(notice);
    const duplicate = records.get(notice.id);
    if (duplicate) {
      if (duplicate.contentHash !== contentHash) throw new Error(`Ambiguous publisher record: ${notice.id}`);
      continue;
    }
    const existing = before.get(notice.id);
    if (existing && publicNoticeHash(existing.notice) !== contentHash) {
      const fields = [...new Set([...Object.keys(notice), ...Object.keys(existing.notice)])]
        .filter(field => !['detailCheckedAt', 'sanomaSummaryHash'].includes(field)
          && noticeContentHash(notice[field] ?? null) !== noticeContentHash(existing.notice[field] ?? null));
      changes.push({ id: notice.id, fields });
    }
    records.set(notice.id, {
      notice, contentHash, raw, firstSeenAt: existing?.firstSeenAt || checkedAt, lastSeenAt: checkedAt
    });
  }
  return { status: 'ok', checkedAt, updatedAt: checkedAt, records: [...records.values()], changes };
}

async function refreshSources(state, readPage, now, selectedAdapters) {
  const results = [];
  for (const adapter of selectedAdapters) {
    const { slug } = adapter.source;
    const previous = state.sources[slug];
    try {
      const fetched = await adapter.fetchNotices(readPage, { previous });
      const rows = Array.isArray(fetched) ? fetched : fetched.rows;
      if (previous?.records?.length && rows.length === 0 && fetched.complete !== false) {
        throw new Error('Publisher unexpectedly returned no notices');
      }
      const { changes, ...next } = updateSource(adapter, previous, rows, now().toISOString());
      if (fetched.complete === false && previous?.records?.length) {
        const seen = new Set(next.records.map(({ notice }) => notice.id));
        next.records.push(...previous.records.filter(({ notice }) => !seen.has(notice.id)));
      }
      const warning = fetched.warning || (Array.isArray(fetched.warnings) ? fetched.warnings.join('; ') : null);
      if (warning) next.status = 'partial';
      state.sources[slug] = next;
      results.push({ slug, count: next.records.length, changes, warning });
    } catch (error) {
      state.sources[slug] = { ...previous, status: 'error', checkedAt: now().toISOString() };
      results.push({ slug, error: error.message });
    }
  }
  return results;
}

export async function syncPoliticalAds({ directory = root, readPage = fetchPage, now = () => new Date(), selectedAdapters = readPage === fetchPage ? officialAdapters : adapters } = {}) {
  const state = await readState(directory);
  const results = await refreshSources(state, readPage, now, selectedAdapters);
  await writeJSON(resolve(directory, statePath), state);
  return results;
}

async function writeJSON(path, data) {
  const temp = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, JSON.stringify(data) + '\n', { flag: 'wx' });
    await rename(temp, path);
  } finally {
    await rm(temp, { force: true });
  }
}

export async function importPoliticalAds(rows, { directory = root, now = new Date() } = {}) {
  if (!Array.isArray(rows) || !rows.length) throw new Error('Expected a non-empty JSON array of reviewed notices');
  const records = new Map(reviewedSources.map(source => [source.slug, new Map()]));
  const checkedAt = now.toISOString();
  for (const [index, raw] of rows.entries()) {
    const source = reviewedSources.find(source => source.slug === raw?.publisherSlug);
    if (!source) throw new Error(`Notice ${index + 1}: expected a manual source slug`);
    const notice = reviewedNotice(source, raw);
    const recordsById = records.get(source.slug);
    if (recordsById.has(notice.id)) throw new Error(`Notice ${index + 1}: duplicate source URL`);
    recordsById.set(notice.id, notice);
  }
  const state = await readState(directory);
  for (const [slug, imported] of records) {
    if (!imported.size) continue;
    const prior = new Map((state.sources[slug]?.records || []).map(record => [record.notice.id, record]));
    for (const [id, notice] of imported) {
      prior.set(id, { notice, contentHash: noticeContentHash(notice), firstSeenAt: prior.get(id)?.firstSeenAt ?? checkedAt, lastSeenAt: checkedAt });
    }
    state.sources[slug] = { status: 'manual', checkedAt, updatedAt: checkedAt, records: [...prior.values()] };
  }
  await writeJSON(resolve(directory, statePath), state);
  return rows.length;
}

export async function politicalAdsBody(directory = root) {
  return JSON.stringify(politicalAdsSnapshot(await readState(directory)));
}

// The publisher refreshes the public snapshot without creating the private importer state.
export async function stagedPoliticalAds(directory, required = process.env.GITHUB_ACTIONS === 'true') {
  let body;
  try {
    body = await readFile(resolve(directory, publicPath), 'utf8');
  } catch (error) {
    if (required || error.code !== 'ENOENT') throw error;
    return politicalAdsBody(directory);
  }
  const snapshot = JSON.parse(body);
  if (snapshot.notices?.length || snapshot.sources?.length !== 1 || snapshot.sources[0].slug !== 'eu_repository') normalizePublishedAds(snapshot);
  return body;
}

async function readPublishedAds() {
  const response = await fetch(publishedUrl, {
    cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20_000),
    headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' }
  });
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 404) return null;
    throw new Error(`Could not read the deployed ad snapshot (HTTP ${response.status})`);
  }
  return readResponse(response, 'json', 64_000_000);
}

export async function publishPoliticalAds({ directory = root, readPage = fetchPage, readPublished = readPublishedAds,
  now = () => new Date(), selectedAdapters = readPage === fetchPage ? officialAdapters : adapters } = {}) {
  const published = await readPublished();
  const state = !published?.notices?.length ? emptyState() : normalizePublishedAds(published);
  const results = await refreshSources(state, readPage, now, selectedAdapters);
  const snapshot = politicalAdsSnapshot(state);
  if (selectedAdapters.length === 1 && selectedAdapters[0] === officialAdapters[0]) {
    snapshot.sources = snapshot.sources.filter(source => source.slug === 'eu_repository');
    snapshot.notices = snapshot.notices.filter(row => row.publisherSlug === 'eu_repository');
  }
  if (snapshot.notices.length || snapshot.sources.length !== 1) normalizePublishedAds(snapshot);
  await writeJSON(resolve(directory, publicPath), snapshot);
  return { results, snapshot };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = process.argv.slice(2);
    if (args[0] === '--import' && args.length === 2) {
      const count = await importPoliticalAds(JSON.parse(await readFile(args[1], 'utf8')));
      console.log(`Imported ${count} reviewed notices`);
    } else {
      const publish = args.length === 1 && args[0] === '--publish';
      const selectedAdapters = args.length === 0 ? officialAdapters : officialAdapters.filter(adapter => args.includes(adapter.source.slug));
      if (!publish && args.some(slug => !selectedAdapters.some(adapter => adapter.source.slug === slug))) {
        throw new Error('Pass source slugs to refresh, --publish, or --import followed by a reviewed JSON file');
      }
      const results = publish ? (await publishPoliticalAds({ selectedAdapters })).results : await syncPoliticalAds({ selectedAdapters });
      for (const result of results) {
        if (result.error) {
          console.error(`${result.slug}: ${result.error}`);
          if (!publish) process.exitCode = 1;
          continue;
        }
        console.log(`${result.slug}: ${result.count} notices, ${result.changes.length} updated`);
        if (result.warning) console.warn(`${result.slug}: ${result.warning}`);
        for (const change of result.changes) console.log(`${change.id}: ${change.fields.join(', ')}`);
      }
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
