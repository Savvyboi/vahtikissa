import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const config = new URL('../config/election-identities.json', import.meta.url);
const queue = new URL('../cache/', import.meta.url);

// Keys are election year, constituency and candidate number, e.g. 2023:020068.
// The reviewer must check both official records. Names never establish a link.
export async function readElectionIdentities() {
  const table = JSON.parse(await readFile(config, 'utf8'));
  const people = new Set();
  for (const [key, row] of Object.entries(table.candidates)) {
    if (!/^2023:\d{6}$/u.test(key) || !/^\d+$/u.test(row.mpId) || typeof row.mpId !== 'string'
        || people.has(row.mpId) || !row.reviewer?.trim() || !Number.isFinite(Date.parse(row.reviewed_at))
        || row.source !== 'https://api.eduskunta.fi/api/v1/kansanedustajat/' + row.mpId) {
      throw new Error('Invalid or duplicate candidate verification: ' + key);
    }
    people.add(row.mpId);
  }
  for (const [hash, row] of Object.entries(table.donations)) {
    if (!/^[a-f0-9]{64}$/u.test(hash) || !/^\d{6}$/u.test(row.key) || !row.reviewer?.trim()
        || !Number.isFinite(Date.parse(row.reviewed_at))) {
      throw new Error('Invalid donation verification: ' + hash);
    }
  }
  return table;
}

export async function writeReviewQueue(name, entries) {
  await mkdir(queue, { recursive: true });
  await writeFile(new URL(name + '-review.json', queue), JSON.stringify(entries, null, 2) + '\n');
}

export function donationId(row) {
  return createHash('sha256').update(JSON.stringify(row)).digest('hex');
}

export function linkCandidates(candidates, members, identities, pending = []) {
  const people = new Set(members.map(member => String(member.id)));
  const keys = Map.groupBy(candidates, row => row.year + ':' + row.key);
  return candidates.map(({ mpId: previous, identity, ...row }) => {
    const key = row.year + ':' + row.key;
    const verified = identities[key];
    if (verified && people.has(verified.mpId) && keys.get(key).length === 1) {
      return { ...row, mpId: verified.mpId, identity: 'verified' };
    }
    pending.push({ key, source: row.source, previous });
    return row;
  });
}

// Recheck historical links at publication so removed approvals cannot survive.
export function verifiedAnswers(snapshot, election, members, identities, pending = []) {
  const officials = new Set(election.candidates.map(row => row.id.slice(0, 2) + row.id.slice(-4)));
  const roster = snapshot.entries.map(row => ({
    ...row, year: 2023, key: String(row.districtId).padStart(2, '0') + String(row.number).padStart(4, '0'),
    source: snapshot.source + '/' + row.districtId + '/candidates/' + row.candidateId
  }));
  const linked = linkCandidates(roster, members, identities, pending);
  const entries = linked.filter(row => row.mpId && officials.has(row.key)).map(row => ({
    districtId: row.districtId, candidateId: row.candidateId, number: row.number, mpId: row.mpId,
    answers: Object.fromEntries(snapshot.questions.flatMap(({ id }) =>
      [1, 2, 4, 5].includes(row.answers?.[id]) ? [[id, row.answers[id]]] : []))
  }));
  return { ...snapshot, entries };
}
