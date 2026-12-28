import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { mepDirectory, officialRecords } from '../meps.js';
import { validateMEPs } from './sync-meps.mjs';
import { readPolicy, reviewKey, reviewFields } from '../etl/lib/editorial.mjs';
import { attribution } from './attribution.mjs';

export async function buildMEPData() {
  const base = new URL('../data/', import.meta.url);
  const read = async file => JSON.parse(await readFile(new URL(file, base), 'utf8'));
  const [snapshot, briefs] = await Promise.all([read('meps.json'), read('mep-briefs.json')]);
  validateMEPs(snapshot);
  const policy = await readPolicy();
  for (const [id, brief] of Object.entries(briefs)) {
    const key = reviewKey([id, brief.issued, brief.brief, brief.evidenceIds]);
    if (policy.suppress.ai.includes('ep-legislation:' + id) || policy.suppress.ai.includes(key)) {
      delete briefs[id];
      continue;
    }
    Object.assign(brief, reviewFields(policy, key), { review_key: key });
  }
  const directory = new URL('eu/', base);
  await mkdir(directory, { recursive: true });
  for (const lang of ['fi', 'sv', 'en']) {
    const data = officialRecords(snapshot, lang, briefs);
    const index = mepDirectory(data);
    data.attribution = index.attribution = attribution('data/eu/' + lang + '.json');
    index.legislationCount = data.legislation.length;
    index.latest = {
      legislation: data.legislation.slice(0, 3),
      votes: data.votes.filter((v, i, rows) => i === 0 || v.subject !== rows[i - 1].subject).slice(0, 3)
        .map(v => ({ id: v.id, title: data.subjects[v.subject][lang], date: v.date })),
      speeches: data.speeches.slice(0, 3).map(({ id, title, member, date }) => ({ id, title: title[lang], member, date }))
    };
    await writeFile(new URL('index-' + lang + '.json', directory), JSON.stringify(index));
    await writeFile(new URL(lang + '.json', directory), JSON.stringify(data));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await buildMEPData();
