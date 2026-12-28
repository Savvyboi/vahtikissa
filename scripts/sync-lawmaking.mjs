import { readFile, mkdir, rename, writeFile, stat } from 'node:fs/promises';
import { cache, fetchLawmaking, readSource } from '../etl/pipelines/lawmaking-source.mjs';
import { fetchExtra } from '../etl/pipelines/lawmaking-extra.mjs';
import { buildPevl } from '../etl/pipelines/pevl.mjs';
import { buildEurope } from '../etl/pipelines/eu-matters.mjs';
import { buildExperts } from '../etl/pipelines/experts.mjs';
import { buildInitiatives } from '../etl/pipelines/initiatives.mjs';
import { helsinkiDate } from '../campaign-finance-data.js';

const root = new URL('../data/', import.meta.url);
const out = new URL('lawmaking/', root);
const read = async (dir, file) => JSON.parse(await readFile(new URL(file + '.json', dir), 'utf8'));
if (!process.argv.includes('--offline')) {
  await fetchLawmaking(['PeVL','HE','KAA','U','E','SuVL','SuVM','AL','bills']);
  await fetchExtra();
}
const parliament = await read(root, 'parliament');
const influence = await read(root, 'influence');
// The initiative file is the final source written during the online refresh.
const date = helsinkiDate((await stat(new URL('initiatives.json', cache))).mtime);
const bills = await readSource('HE');
const opinions = await readSource('PeVL');
const xml = new Map(await read(cache, 'decisions'));
const assessments = buildPevl(opinions, bills, xml);
const experts = buildExperts(await readSource('AL'), influence.lobbying);
const initiatives = buildInitiatives(await read(cache, 'initiatives'), await readSource('KAA'), parliament, date);
if (initiatives.unmatched.length) throw new Error('Review unmatched KAA records before publishing: ' + initiatives.unmatched.join(', '));
const eu = buildEurope([...await readSource('U'), ...await readSource('E')],
  [...await readSource('SuVL'), ...await readSource('SuVM')], bills, await readSource('bills'), xml);
const known = new Set(parliament.legislation.map(x => x.id));
for (const row of assessments) row.local = known.has(row.he_id);
for (const row of eu.cases) row.local = known.has(row.matter_id);
for (const row of eu.tags) row.local = known.has(row.he_id);
for (const row of initiatives.rows) if (row.kaa_id) row.local = known.has(row.kaa_id);
const outputs = {
  pevl_monitor: { assessments, examined: opinions.length },
  eu_matters: eu, citizens_initiatives: initiatives,
  committee_experts: { ...experts.overview, registerDate: influence.metadata.generatedAt },
  ...Object.fromEntries(Object.entries(experts.years).map(([year, rows]) => ['experts-' + year, { rows }]))
};
const count = name => data => (data?.[name] || []).length;
for (const [file, contents] of Object.entries(outputs)) {
  const size = file === 'committee_experts' ? data => Object.keys(data.byMatter).length :
    count(file === 'pevl_monitor' ? 'assessments' : file === 'eu_matters' ? 'cases' : 'rows');
  const previous = await read(out, file).catch(error => {
    if (error.code !== 'ENOENT') throw error;
  });
  if (!size(contents) || (previous && size(contents) < size(previous) * .95)) throw new Error('Unexpected drop in ' + file);
}
await mkdir(out, { recursive: true });
for (const [file, contents] of Object.entries(outputs)) {
  const temp = new URL(file + '.' + process.pid + '.tmp', out);
  await writeFile(temp, JSON.stringify({ version: 1, date, ...contents }) + '\n');
  await rename(temp, new URL(file + '.json', out));
}
console.log(assessments.length, 'HE assessments,', initiatives.rows.filter(r => r.kaa_id).length, 'initiatives linked,',
  eu.cases.length, 'EU matters,', eu.tags.length, 'EU-linked bills,', Object.values(experts.years).flat().length, 'expert statements.');
