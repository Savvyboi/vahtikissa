import { fetchJSONWithTimeout, filterItems, localizedSearchFields, parliamentMatterUrl } from './app-utils.js';
import { helsinkiDay } from './helsinki-day.js';
export { helsinkiDay } from './helsinki-day.js';

export { quizVoteIds } from './vote-match-questions.js';

const choices = ['yes', 'no', 'abstain', 'absent', 'other'];
const binary = choice => choice === 'yes' || choice === 'no';
export async function parliamentResource(data, name, fetchJSON = fetchJSONWithTimeout) {
  const version = data.metadata.generatedAt;
  const resource = await fetchJSON(`./data/parliament/${name}.json?v=${encodeURIComponent(version)}`);
  if (resource?.snapshot !== version) throw new Error('Parliament snapshots differ');
  return resource;
}

const point = { no: 0, neutral: 0.5, yes: 1 };

export function voteValue(choice, neutralAbsences = false) {
  if (binary(choice) || choice === 'neutral') return point[choice];
  return neutralAbsences && ['absent', 'abstain'].includes(choice) ? 0.5 : null;
}

export function scoreVoteMatch(answers, ballotsByVote, members, { stars = {}, neutralAbsences = false } = {}) {
  const recordedMembers = new Map(members.map(member => [String(member.id), member]));
  const mpScores = new Map(), partyScores = new Map();
  const scores = (map, id, actual, voteId, answer, group = '') => {
    if (!map.has(id)) map.set(id, { id, matches: 0, compared: 0, positions: {}, groups: {}, earned: 0, weight: 0 });
    const row = map.get(id);
    row.positions[voteId] = actual;
    if (group) row.groups[voteId] = group;
    const value = voteValue(actual, neutralAbsences);
    if (value === null) return;
    row.compared++;
    if (answer === actual) row.matches++;
    const weight = stars[voteId] ? 2 : 1;
    row.weight += weight;
    row.earned += weight * (1 - Math.abs(point[answer] - value));
  };
  let answered = 0;
  const splits = {};
  for (const [voteId, answer] of Object.entries(answers)) {
    if (voteValue(answer) === null) continue;
    const ballots = ballotsByVote[voteId];
    if (!Array.isArray(ballots) || !ballots.length) throw new Error('Missing roll call for ' + voteId);
    answered++;
    const seen = new Set(), parties = new Map();
    for (const { mpId, party, choice } of ballots) {
      const id = String(mpId);
      if (seen.has(id)) throw new Error('Duplicate ballot for ' + voteId);
      seen.add(id);
      if (recordedMembers.has(id)) scores(mpScores, id, choice, voteId, answer, party);
      if (!party || !binary(choice)) continue;
      if (!parties.has(party)) parties.set(party, { yes: 0, no: 0 });
      parties.get(party)[choice]++;
    }
    splits[voteId] = Object.fromEntries(parties);
    for (const [party, { yes, no }] of parties) {
      scores(partyScores, party, yes === no ? 'tie' : yes > no ? 'yes' : 'no', voteId, answer);
    }
  }
  const minimum = Math.max(3, Math.ceil(answered / 2));
  // Retain every MP for the map. Only comparable records qualify for a ranking.
  for (const [id, member] of recordedMembers) {
    if (!mpScores.has(id)) mpScores.set(id, { id, compared: 0, positions: {}, groups: {} });
    mpScores.get(id).party = member.party;
  }
  const finish = map => [...map.values()].filter(row => row.compared >= minimum)
    .sort((a, b) => b.earned * a.weight - a.earned * b.weight || b.compared - a.compared || a.id.localeCompare(b.id));
  return { answered, minimum, members: finish(mpScores), parties: finish(partyScores), splits,
    allMembers: [...mpScores.values()], allParties: [...partyScores.values()] };
}

const text = (value, key, lang) => (lang === 'sv' ? value[key + 'Sv'] : '') || value[key] || '';
const counts = record => Object.fromEntries(choices.map(choice => [choice, Number(record?.[choice]) || 0]));
const memberName = member => [member?.firstName, member?.lastName].filter(Boolean).join(' ');
const sessionId = vote => `${vote.year}-${vote.sessionNumber}`;
const isAllowedSource = /^https:\/\/(?:[a-z0-9-]+\.)*eduskunta\.fi\//iu;
function parliamentSource(value) {
  return isAllowedSource.test(typeof value === 'string' ? value : '') ? value : '';
}

export function filterReportRecords(records, params, searchFields) {
  const { query, from, to } = params;
  return filterItems(records, query, localizedSearchFields(searchFields)).filter(record => {
    const date = helsinkiDay(record.date);
    return date && (!from || date >= from) && (!to || date <= to);
  });
}

export function reportVotes(data, params, { ballots = [], partyVotes = {} } = {}) {
  const byVote = new Map(ballots.map(ballot => [ballot.voteId, ballot]));
  return filterReportRecords(data.votes, params, ['title', 'document', 'question', 'stage']).flatMap(vote => {
    const ballot = byVote.get(vote.id);
    const partyTally = params.party ? Object.hasOwn(partyVotes[vote.id] || {}, params.party)
      && partyVotes[vote.id][params.party] : null;
    if (params.mpId && (!ballot || (params.party && ballot.party !== params.party))) return [];
    if (!params.mpId && params.party && !partyTally) return [];
    const choiceCounts = ballot
      ? Object.fromEntries(choices.map(choice => [choice, Number(ballot.choice === choice)]))
      : counts(partyTally || vote);
    return [{
      recordType: 'vote', id: vote.id, date: helsinkiDay(vote.date), sessionId: sessionId(vote),
      document: text(vote, 'document', params.lang), title: text(vote, 'title', params.lang),
      question: text(vote, 'question', params.lang), stage: text(vote, 'stage', params.lang),
      mpId: ballot ? String(ballot.mpId) : '', person: ballot ? memberName(ballot) : '',
      party: ballot?.party || params.party, choice: ballot?.choice || '',
      ...choiceCounts, sourceUrl: parliamentSource(vote.resultUrl || vote.documentUrl)
    }];
  });
}

export function reportSpeeches(speeches, params) {
  const scoped = speeches.filter(speech =>
    (!params.mpId || String(speech.mpId) === params.mpId) && (!params.party || speech.party === params.party)
  );
  const searchable = params.query ? scoped.map(speech => ({
    ...speech,
    searchTerms: [memberName(speech), ...(speech.documents || []).map(document => document.label),
      ...(speech.documentsSv || []).map(document => document.label)].join(' ')
  })) : scoped;
  return filterReportRecords(searchable, params, ['agenda', 'type', 'searchTerms']).map(speech => {
    const document = (params.lang === 'sv' ? speech.documentsSv?.[0] : null) || speech.documents?.[0];
    // The Finnish document identifier works with the official matter route.
    const originalDocument = speech.documents?.[0]?.label || document?.label;
    return {
      recordType: 'speech', id: speech.id, date: helsinkiDay(speech.date), sessionId: speech.session,
      document: document?.label || '', title: text(speech, 'agenda', params.lang),
      question: '', stage: speech.type, mpId: String(speech.mpId || ''), person: memberName(speech),
      party: speech.party, choice: '', ...Object.fromEntries(choices.map(choice => [choice, ''])),
      sourceUrl: originalDocument ? parliamentMatterUrl(originalDocument) : ''
    };
  });
}

export const reportColumns = [
  'recordType', 'id', 'date', 'sessionId', 'document', 'title', 'question', 'stage',
  'mpId', 'person', 'party', 'choice', ...choices, 'sourceUrl'
];

export const catalogueColumns = {
  votes: [
    'id', 'sessionId', 'document', 'date', 'title', 'titleSv', 'question', 'questionSv', 'stage', 'stageSv',
    'yes', 'no', 'abstain', 'absent', 'total', 'sourceUrl'
  ],
  members: ['id', 'firstName', 'lastName', 'party', 'votes', 'speeches'],
  sessions: ['id', 'year', 'number', 'date', 'title', 'titleSv', 'voteCount', 'speechCount'],
  speeches: ['id', 'mpId', 'sessionId', 'party', 'date', 'agenda', 'agendaSv', 'type', 'documentIds'],
  legislation: ['id', 'documentSv', 'title', 'titleSv', 'firstDate', 'latestDate', 'decision', 'decisionSv', 'sourceUrl'],
  'party-votes': ['voteId', 'party', ...choices, 'total'],
  ballots: ['voteId', 'mpId', 'party', 'choice']
};
export const catalogueJoins = {
  votes: ['votes.sessionId → sessions.id', 'votes.document → legislation.id'],
  members: ['members.id ← ballots.mpId', 'members.id ← speeches.mpId'],
  sessions: ['sessions.id ← votes.sessionId', 'sessions.id ← speeches.sessionId'],
  speeches: ['speeches.mpId → members.id', 'speeches.sessionId → sessions.id', 'speeches.documentIds[] → legislation.id'],
  legislation: ['legislation.id ← votes.document', 'legislation.id ← speeches.documentIds[]'],
  'party-votes': ['party-votes.voteId → votes.id', '(voteId, party)'],
  ballots: ['ballots.voteId → votes.id', 'ballots.mpId → members.id', '(voteId, mpId)']
};

function projectRows(items, columns, augment) {
  if (!Array.isArray(items)) throw new Error('Missing catalogue rows');
  return items.map(item => {
    const row = augment ? augment(item) : item;
    return Object.fromEntries(columns.map(key => [key, row[key] ?? '']));
  });
}

export async function catalogueRows(key, data, loader, year) {
  const columns = catalogueColumns[key];
  if (key === 'votes') return projectRows(data.votes, columns, vote => ({
    ...vote, sessionId: sessionId(vote), sourceUrl: parliamentSource(vote.resultUrl)
  }));
  if (key === 'members') return projectRows(data.members, columns, member => ({
    ...member, votes: member.stats?.votes, speeches: member.stats?.speeches
  }));
  if (key === 'sessions') return projectRows(data.sessions, columns, session => ({
    ...session, voteCount: session.voteIds?.length
  }));
  if (key === 'speeches') return projectRows(await loader.loadSpeeches(), columns, speech => ({
    ...speech, sessionId: speech.session, documentIds: (speech.documents || []).map(document => document.label).filter(Boolean)
  }));
  if (key === 'legislation') {
    const { legislation } = await loader.loadRoute({ page: 'legislation', id: null }, 'full');
    return projectRows(legislation, columns, matter => ({ ...matter, sourceUrl: parliamentSource(matter.url) }));
  }
  if (key === 'party-votes') {
    const { partyVotes } = await parliamentResource(data, key);
    return Object.entries(partyVotes).flatMap(([voteId, parties]) =>
      Object.entries(parties).map(([party, tally]) => ({ voteId, party, ...counts(tally), total: tally.total }))
    );
  }
  if (key === 'ballots' && /^\d{4}$/u.test(year) && data.votes.some(vote => helsinkiDay(vote.date).startsWith(year + '-'))) {
    const { ballots } = await parliamentResource(data, 'ballots-' + year);
    return projectRows(ballots, columns, ([voteId, mpId, party, choice]) => ({ voteId, mpId: String(mpId), party, choice }));
  }
  throw new Error('Unknown export dataset');
}
