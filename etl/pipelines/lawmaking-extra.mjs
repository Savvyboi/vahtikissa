import { pathToFileURL } from 'node:url';
import { fetchWithCache } from '../lib/fetchWithCache.mjs';
import { readSource, saveSource } from './lawmaking-source.mjs';
import { conclusion } from './pevl.mjs';

const api = 'https://www.kansalaisaloite.fi/api/v1/';
async function load(url) {
  const response = await fetchWithCache(url, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error('HTTP ' + response.status + ' on ' + url);
  return response;
}

export async function collectInitiatives(get = async path => (await load(api + path)).json()) {
  const rows = new Map();
  // The listing API caps requests at 50 and ignores minSupportCount.
  for (let offset = 0; ; offset += 50) {
    const page = await get('initiatives?limit=50&offset=' + offset + '&orderBy=mostSupports');
    if (!Array.isArray(page) || !page.length && !rows.size) throw new Error('No initiative data');
    for (const item of page) {
      const id = /\/(\d+)$/u.exec(item.id)?.[1];
      if (!id || !Number.isInteger(item.totalSupportCount) || rows.has(id)) throw new Error('Invalid initiative page');
      if (item.totalSupportCount < 50000) continue;
      rows.set(id, { id, title: item.name.fi || item.name.sv, start: item.startDate, count: item.totalSupportCount });
    }
    if (page.length < 50 || page.every(row => row.totalSupportCount < 50000)) break;
  }
  for (const row of rows.values()) {
    const days = await get('supports-by-date/' + row.id);
    let count = 0;
    for (const { d, n } of days.sort((a, b) => a.d.localeCompare(b.d))) {
      if (!Number.isInteger(n) || n < 0) throw new Error('Unexpected support count');
      count += n;
      if (count >= 50000) { row.reached = d; break; }
    }
  }
  return [...rows.values()];
}

export async function fetchDecisions() {
  const xml = [];
  const opinions = (await readSource('PeVL')).filter(doc => doc.vireilletuloEduskuntatunnus?.startsWith('HE '));
  for (const doc of [...opinions, ...await readSource('SuVL'), ...await readSource('SuVM')]) {
    if (conclusion(doc.fullText || '')) continue;
    if (!/^EDK-\d{4}-AK-\d+$/u.test(doc.edktunnus)) throw new Error('Invalid statement identifier');
    const source = await load('https://api.eduskunta.fi/api/v1/asiakirjat/edktunnus/' + doc.edktunnus + '/xml');
    xml.push([doc.edktunnus, await source.text()]);
  }
  await saveSource('decisions', xml);
}

export async function fetchExtra() {
  await fetchDecisions();
  await saveSource('initiatives', await collectInitiatives());
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await fetchExtra();
