import { mkdir, writeFile, rename, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { fetchWithCache } from '../lib/fetchWithCache.mjs';
import { createParliamentRequest } from '../../scripts/sync-data.mjs';

export const cache = new URL('../cache/lawmaking/', import.meta.url);
const request = createParliamentRequest({ fetcher: fetchWithCache });
const years = Array.from({ length: new Date().getFullYear() - 2022 }, (_, index) => 2023 + index);
const fields = ['eduskuntatunnus', 'laadintapvm', 'asiakirjatyyppikoodi'];
const documents = [...fields, 'edktunnus', 'nimeketeksti', 'vireilletuloEduskuntatunnus', 'liiteSaatavilla', 'valiokuntanimi', 'kielikoodi'];

export async function collectRecords(type, year, get = request) {
  const matter = ['HE','U','E','KAA'].includes(type);
  const billText = type === 'bills';
  const category = matter ? 'valtiopaivaasia' : 'asiakirja';
  const filters = { valtiopaivavuosi: String(year), [matter ? 'asiakirjatyyppikoodi.fi' : 'asiakirjatyyppikoodi']: billText ? 'HE' : type };
  if (!matter && type !== 'AL') filters.kielikoodi = 'fi';
  const list = matter ? [...fields, 'antaja', 'nimeke', 'euViittaukset', 'asiasanat', 'kokonaispaatosnimi',
    'paattymispvm', 'keskeisetAsiakirjat', ...(type === 'HE' ? [] : ['kasittelyt'])]
    : [...documents, ...(type === 'AL' ? [] : ['fullText'])];
  const rows = new Map();
  let total, offset = 0, size = billText ? 25 : type === 'AL' ? 1000 : 100;
  do {
    const q = { category, maxResults: size, startFromIndex: offset, combinedSearch: false,
      fields: { operation: 'include', list }, sort: [{ property: 'laadintapvm', ascending: true }],
      expression: { and: Object.entries(filters).map(([property, match]) => ({ property, match })) } };
    let result;
    try {
      result = await get('/search/?' + new URLSearchParams({ q: JSON.stringify(q) }));
    } catch (error) {
      if (size === 1 || !/^(?:413|5\d\d) /u.test(error.message)) throw error;
      size = Math.max(1, Math.floor(size / 2));
      continue;
    }
    total = result.searchMetadata?.totalResultCount;
    if (!Number.isInteger(total) || !Array.isArray(result.results) || (offset < total && !result.results.length)) {
      throw new Error('Incomplete Eduskunta data for ' + type + ' ' + year);
    }
    for (const wrapper of result.results) {
      const row = wrapper[category];
      const id = wrapper.id;
      if (!id || !row || rows.has(id)) throw new Error('Missing or duplicate ' + type + ' record at ' + offset + ': ' + id);
      rows.set(id, Object.fromEntries(Object.entries(row).filter(([, value]) => value != null)));
    }
    offset += result.results.length;
  } while (offset < total);
  if (rows.size !== total) throw new Error('Eduskunta results changed during pagination');
  return [...rows.values()];
}

export async function saveSource(name, rows) {
  await mkdir(cache, { recursive: true });
  const temp = new URL(name + '.' + process.pid + '.tmp', cache);
  await writeFile(temp, JSON.stringify(rows));
  await rename(temp, new URL(name + '.json', cache));
  console.log(name, rows.length);
}

export async function readSource(type) {
  return (await Promise.all(years.map(year => readFile(new URL(type + year + '.json', cache), 'utf8').then(JSON.parse)))).flat();
}

export async function fetchLawmaking(types, resume = false) {
  for (const type of types) {
    for (const year of years) {
      const name = type + year;
      if (resume && await readFile(new URL(name + '.json', cache)).then(() => true, () => false)) continue;
      const rows = await collectRecords(type, year);
      if (!rows.length && year < new Date().getFullYear() && !['SuVM','SuVL'].includes(type)) throw new Error('Missing ' + name);
      await saveSource(name, rows);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await fetchLawmaking(['PeVL','HE','KAA','U','E','SuVL','SuVM','AL','bills'], process.argv.includes('--resume'));
}
