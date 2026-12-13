import { rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { calendarDay, calendarLink, calendarWindow, offsetDay } from '../home-calendar-data.js';
import { decodeHtml } from './political-ads-normalize.mjs';
import { textFromXml } from './lib.mjs';

const target = new URL('../data/home-calendar.json', import.meta.url);
const languages = ['fi', 'sv', 'en'];
const source = 'https://api.eduskunta.fi/api/v1/search';
const pageSize = 100;
const categories = {
  taysistunnot: 'plenary',
  kansalaisinfo: 'citizen',
  valiokunnat: 'committee',
  'valiokuntien-julkiset-kokoukset': 'committee'
};

function plainText(value) {
  return decodeHtml(textFromXml(value || '')).replace(/[\s\u200b]+/gu, ' ').trim();
}

function translated(source, convert) {
  return Object.fromEntries(languages.flatMap(lang => {
    const value = convert(source?.[lang]);
    return value?.length ? [[lang, value]] : [];
  }));
}

function briefText(value) {
  const text = plainText(value);
  if (text.length <= 640) return text;
  const preview = text.slice(0, 640);
  return preview.slice(0, preview.lastIndexOf(' ') > 0 ? preview.lastIndexOf(' ') : 640) + '…';
}

function sourceLinks(values) {
  const links = (Array.isArray(values) ? values : []).flatMap(link => {
    const url = calendarLink(link?.kohde);
    const label = plainText(link?.nimi);
    return url && label ? [{ url, label }] : [];
  });
  return [...new Map(links.map(link => [link.url, link])).values()];
}

export function normalizeCalendarEvent(event) {
  const start = Date.parse(event?.ajankohta);
  const title = translated(event?.otsikko, plainText);
  if (!event?.id || !Number.isFinite(start) || !Object.keys(title).length) return null;
  const end = Date.parse(event.loppuajankohta);
  const startsAt = new Date(start).toISOString();
  const endsAt = end > start ? new Date(end).toISOString() : null;
  const date = calendarDay(new Date(start));
  const lastDay = endsAt ? calendarDay(new Date(end - 1)) : date;
  const category = languages.map(lang => event.kategoria?.[lang]).find(Boolean);
  const kind = Object.hasOwn(categories, category) ? categories[category] : 'event';
  const description = translated(event.kuvaus, briefText);
  return {
    id: event.id, date, ...(lastDay > date ? { through: lastDay } : {}),
    startsAt, ...(endsAt ? { endsAt } : {}), kind, title, description,
    ...(kind === 'plenary' && /\bistuntovaraus\b/iu.test(description.fi || '') ? { reserved: true } : {}),
    location: translated(event.sijainti, plainText),
    links: translated(event.linkit, sourceLinks)
  };
}

export async function fetchCalendarSnapshot({ now = new Date(), fetchImpl = fetch } = {}) {
  const range = calendarWindow(calendarDay(now));
  const events = new Map();
  let total;
  let offset = 0;
  do {
    const response = await fetchImpl(source, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        category: 'tapahtuma', maxResults: pageSize, startFromIndex: offset,
        // The API takes date-only bounds. Widen the UTC query and filter by Helsinki dates.
        expression: { property: 'ajankohta', fromDate: offsetDay(range.from, -1), toDate: offsetDay(range.until, 1) },
        sort: [{ property: 'ajankohta', ascending: true }]
      })
    });
    if (!response.ok) throw new Error(`Eduskunta events: HTTP ${response.status}`);
    const { results, searchMetadata } = await response.json();
    const count = searchMetadata?.totalResultCount;
    if (!Number.isInteger(count) || count < 0 || count > 10000 || !Array.isArray(results)
        || (total !== undefined && count !== total) || results.length !== Math.min(pageSize, count - offset)) {
      throw new Error('Eduskunta returned an incomplete calendar response');
    }
    total = count;
    for (const result of results) {
      if (result?.type !== 'Tapahtuma' || !result.tapahtuma) throw new Error('Eduskunta returned a non-event record');
      const event = normalizeCalendarEvent(result.tapahtuma);
      if (!event) throw new Error('Eduskunta returned an event without a valid ID, start or title');
      if (event.date >= range.until || (event.through || event.date) < range.from) continue;
      const { id, ...fields } = event;
      const key = JSON.stringify(fields);
      if (!events.has(key) || id < events.get(key).id) events.set(key, event);
    }
    offset += results.length;
  } while (offset < total);
  return { updatedAt: now.toISOString(), ...range, events: [...events.values()].sort(
    (first, second) => first.startsAt.localeCompare(second.startsAt) || first.id.localeCompare(second.id)
  ) };
}

async function sync() {
  const snapshot = await fetchCalendarSnapshot();
  const temporary = new URL(`home-calendar-${randomUUID()}.tmp`, target);
  try {
    await writeFile(temporary, JSON.stringify(snapshot, null, 2) + '\n');
    await rename(temporary, target);
  } finally {
    await rm(temporary, { force: true });
  }
  console.log(`Synced ${snapshot.events.length} Eduskunta calendar events.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await sync();
