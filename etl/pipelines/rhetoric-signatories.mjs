import { readFile, rename, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { createParliamentRequest, normalizeMatter } from '../../scripts/sync-data.mjs';

const DATA = new URL('../../data/', import.meta.url);
const SOURCE = 'https://api.eduskunta.fi/api/v1';
const PAGE_SIZE = 1000;
const parliament = JSON.parse(await readFile(new URL('parliament.json', DATA), 'utf8'));
const request = createParliamentRequest({ api: SOURCE });
const byYearAndType = new Map();
for (const matter of parliament.legislation) {
  const parsed = /^(KK|TAA) \d+\/(\d{4}) vp$/u.exec(matter.id);
  if (!parsed) continue;
  const key = `${parsed[1]} ${parsed[2]}`;
  if (!byYearAndType.has(key)) byYearAndType.set(key, new Set());
  byYearAndType.get(key).add(matter.id);
}

const matters = {};
for (const [key, ids] of byYearAndType) {
  const [type, year] = key.split(' ');
  let startFromIndex = 0;
  while (ids.size) {
    const q = JSON.stringify({
      category: 'valtiopaivaasia', maxResults: PAGE_SIZE, startFromIndex,
      expression: { and: [
        { property: 'eduskuntatunnus.fi', match: type },
        { property: 'valtiopaivavuosi', match: year }
      ] },
      sort: [{ property: 'laadintapvm', ascending: false }]
    });
    const page = await request(`/search/?${new URLSearchParams({ q })}`);
    if (!Array.isArray(page.results)) throw new Error(`Missing Eduskunta records for ${key}`);
    for (const record of page.results) {
      if (!ids.has(record.valtiopaivaasia?.eduskuntatunnus?.fi)) continue;
      const { id, firstSignatories } = normalizeMatter(record);
      if (firstSignatories?.length) {
        matters[id] = firstSignatories;
        ids.delete(id);
      }
    }
    startFromIndex += page.results.length;
    await delay(1100);
    if (page.results.length < PAGE_SIZE || startFromIndex >= page.searchMetadata?.totalResultCount) break;
  }
  console.log(`${key}: ${ids.size} snapshot records without a matched first signatory.`);
}

const output = new URL('rhetoric-signatories.json', DATA);
const temporary = new URL(`rhetoric-signatories.json.${process.pid}.tmp`, DATA);
await writeFile(temporary, JSON.stringify({
  version: 1,
  source: SOURCE,
  retrievedAt: new Date().toISOString(),
  matters: Object.fromEntries(Object.entries(matters).sort(([a], [b]) => a.localeCompare(b, 'fi')))
}) + '\n');
await rename(temporary, output);
console.log(`Matched first signatories for ${Object.keys(matters).length} snapshot records.`);
