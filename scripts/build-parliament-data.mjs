import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { policyTopicKeys } from '../app-utils.js';
import { helsinkiDay } from '../helsinki-day.js';
import { buildMEPData } from './build-meps.mjs';

const source = new URL('../data/parliament.json', import.meta.url);
const committees = new URL('../data/committee-index.json', import.meta.url);
const calendarSource = new URL('../data/home-calendar.json', import.meta.url);
const output = new URL('../data/parliament/', import.meta.url);

function overviewVotes(votes) {
  const byDate = new Intl.Collator('fi', { numeric: true, sensitivity: 'base' });
  const latest = [...votes].sort((a, b) => byDate.compare(b.date || '', a.date || ''));
  const selected = new Set(latest.slice(0, 8));
  const byTopicDate = [...votes].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  byTopicDate.slice(0, 3).forEach(vote => selected.add(vote));
  const topicCounts = new Map();
  // Keep the three newest votes per topic even if they fall outside the main list.
  for (const vote of byTopicDate) {
    for (const topic of policyTopicKeys(vote)) {
      const count = topicCounts.get(topic) || 0;
      if (count === 3) continue;
      topicCounts.set(topic, count + 1);
      selected.add(vote);
    }
  }
  return [...selected];
}

// Keep the original snapshot for validation/exports; derive smaller browser payloads.
export function parliamentChunks(data, committeeIndex = {}, calendar) {
  const snapshot = data.metadata.generatedAt;
  const votes = data.votes;
  const overview = overviewVotes(votes);
  // A single budget can account for dozens of votes with the same committee list.
  const committeesFor = rows => Object.fromEntries([...new Set(rows.map(vote => vote.document))]
    .filter(id => committeeIndex.matters?.[id]).map(id => [id, committeeIndex.matters[id]]));
  const legislation = data.legislation.map(matter => ({ ...matter, committees: committeeIndex.matters?.[matter.id] || [] }));
  const byVote = new Map(votes.map(vote => [vote.id, []]));
  const byMember = new Map(data.members.map(member => [String(member.id), { ballots: [], speeches: [] }]));
  const bySession = new Map(data.sessions.map(session => [session.id, []]));
  const ballotYearsByVote = new Map(votes.map(vote => [vote.id, (helsinkiDay(vote.date) || String(vote.year || '')).slice(0, 4)]));
  const byBallotYear = new Map();
  const partyVotes = {};
  for (const ballot of data.ballots) {
    const [voteId, mpId, party, choice] = Array.isArray(ballot) ? ballot : [ballot.voteId, ballot.mpId, ballot.party, ballot.choice];
    byVote.get(voteId)?.push(ballot);
    byMember.get(String(mpId))?.ballots.push(ballot);
    const year = ballotYearsByVote.get(voteId);
    if (/^\d{4}$/u.test(year || '')) {
      if (!byBallotYear.has(year)) byBallotYear.set(year, []);
      byBallotYear.get(year).push([voteId, mpId, party, choice]);
    }
    const tally = ((partyVotes[voteId] ||= {})[party] ||= { yes: 0, no: 0, abstain: 0, absent: 0, other: 0, total: 0 });
    tally[choice] = (tally[choice] || 0) + 1;
    tally.total++;
  }
  for (const speech of data.speeches) {
    byMember.get(String(speech.mpId))?.speeches.push(speech);
    bySession.get(speech.session)?.push(speech);
  }
  const mattersByVote = new Map();
  for (const matter of legislation) for (const id of matter.voteIds || []) {
    if (!mattersByVote.has(id)) mattersByVote.set(id, []);
    mattersByVote.get(id).push(matter);
  }
  const mattersById = new Map(legislation.map(matter => [matter.id, matter]));
  const chunks = new Map([
    ['overview.json', {
      metadata: data.metadata, votes: overview, voteCommittees: committeesFor(overview),
      ...(calendar && { calendar: {
        ...calendar, events: calendar.events.map(({ description, links, ...event }) => event)
      } })
    }],
    ['core.json', { metadata: data.metadata, votes: data.votes, members: data.members, parties: data.parties, sessions: data.sessions,
      voteCommittees: committeesFor(votes) }],
    ['speeches.json', { snapshot, speeches: data.speeches }],
    ['legislation.json', { snapshot, legislation }],
    ['party-votes.json', { snapshot, partyVotes }]
  ]);
  votes.forEach((vote, index) => chunks.set(`vote-${index}.json`, {
    snapshot, ballots: byVote.get(vote.id),
    legislation: mattersByVote.get(vote.id) || (mattersById.has(vote.document) ? [mattersById.get(vote.document)] : [])
  }));
  for (const [year, ballots] of byBallotYear) chunks.set(`ballots-${year}.json`, { snapshot, ballots });
  data.members.forEach((member, index) => chunks.set(`member-${index}.json`, { snapshot, ...byMember.get(String(member.id)) }));
  data.sessions.forEach((session, index) => chunks.set('session-' + index + '.json', { snapshot, speeches: bySession.get(session.id) }));
  return chunks;
}

export async function buildParliamentData({ force = false } = {}) {
  await buildMEPData();
  if (!force) {
    try {
      const [core, overview, raw, committee, builder, topics, dates, calendar] = await Promise.all([
        stat(new URL('core.json', output)), stat(new URL('overview.json', output)), stat(source), stat(committees),
        stat(new URL(import.meta.url)), stat(new URL('../app-utils.js', import.meta.url)),
        stat(new URL('../helsinki-day.js', import.meta.url)), stat(calendarSource)
      ]);
      if (Math.min(core.mtimeMs, overview.mtimeMs) >= Math.max(raw.mtimeMs, committee.mtimeMs, builder.mtimeMs, topics.mtimeMs, dates.mtimeMs, calendar.mtimeMs)) return;
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const [data, index, calendar] = await Promise.all(
    [source, committees, calendarSource].map(file => readFile(file, 'utf8').then(JSON.parse))
  );
  const chunks = parliamentChunks(data, index, calendar);
  await mkdir(output, { recursive: true });
  const entries = [...chunks].filter(([name]) => name !== 'core.json' && name !== 'overview.json');
  for (let start = 0; start < entries.length; start += 32) {
    await Promise.all(entries.slice(start, start + 32).map(([name, payload]) => writeFile(new URL(name, output), JSON.stringify(payload))));
  }
  // Write the entry points last so an interrupted build is regenerated next time.
  await writeFile(new URL('overview.json', output), JSON.stringify(chunks.get('overview.json')));
  await writeFile(new URL('core.json', output), JSON.stringify(chunks.get('core.json')));
  console.log(`Prepared ${chunks.size} Parliament payloads; core ${(Buffer.byteLength(JSON.stringify(chunks.get('core.json'))) / 1e6).toFixed(2)} MB.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  buildParliamentData({ force: true }).catch(error => { console.error(error); process.exitCode = 1; });
}
