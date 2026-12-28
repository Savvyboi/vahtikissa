import { readFile } from 'node:fs/promises';
import { readElectionIdentities, verifiedAnswers, writeReviewQueue } from '../etl/lib/election-identities.mjs';

const read = async name => JSON.parse(await readFile(new URL('../data/' + name + '.json', import.meta.url), 'utf8'));
const [election, parliament, snapshot, table] = await Promise.all([
  read('elections-2023'), read('parliament'), read('promise-answers'), readElectionIdentities()
]);
const pending = [];
const { entries } = verifiedAnswers(snapshot, election, parliament.members, table.candidates, pending);
await writeReviewQueue('questionnaire', pending);
console.log('Verified questionnaire records:', entries.length, 'Pending identity review:', pending.length);
