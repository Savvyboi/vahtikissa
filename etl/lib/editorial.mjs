import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { buildIndexes } from '../../scripts/lib.mjs';

export const policyPath = 'etl/config/editorial.json';

const fields = {
  members: ['firstName', 'lastName'],
  votes: ['title', 'titleSv', 'question', 'questionSv', 'detail', 'detailSv'],
  legislation: ['title', 'titleSv', 'decision', 'decisionSv'],
  gifts: ['description', 'descriptionSv', 'donor'],
  interests: ['description', 'descriptionSv', 'category', 'categorySv'],
  lobbying: ['topic', 'actor', 'customer']
};

export function parsePolicy(text) {
  const { suppress, reviews, corrections = {}, responsible_editor = null } = JSON.parse(text);
  const keys = [...Object.keys(fields), 'ai'];
  if (!suppress || Object.keys(suppress).some(key => !keys.includes(key)) ||
      keys.some(key => !Array.isArray(suppress[key]) || suppress[key].some(id => typeof id !== 'string' || !id.trim()))) {
    throw new Error('Invalid editorial suppression list');
  }
  if (responsible_editor && (!responsible_editor.name?.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(responsible_editor.email))) {
    throw new Error('Invalid responsible editor');
  }
  for (const [kind, records] of Object.entries(corrections)) {
    if (!Object.hasOwn(fields, kind) || !records || Array.isArray(records)) throw new Error('Invalid correction group: ' + kind);
    for (const [id, patch] of Object.entries(records)) {
      if (!id.trim() || !patch || !Object.keys(patch).length || Object.entries(patch).some(([field, value]) =>
        !fields[kind].includes(field) || typeof value !== 'string' || !value.trim() || /[<>]/u.test(value))) {
        throw new Error('Invalid editorial correction: ' + kind + '/' + id);
      }
    }
  }
  if (!reviews || typeof reviews !== 'object' || Array.isArray(reviews)) throw new Error('Invalid review table');
  for (const [file, review] of Object.entries(reviews)) {
    if (!/^[a-f0-9]{64}\.json$/u.test(file) || review?.human_reviewed !== true ||
        typeof review.reviewer !== 'string' || !review.reviewer.trim() || !Number.isFinite(Date.parse(review.reviewed_at))) {
      throw new Error('Invalid editorial review for ' + file);
    }
  }
  return { suppress, reviews, corrections, responsible_editor };
}

export async function readPolicy() {
  return parsePolicy(await readFile(new URL('../config/editorial.json', import.meta.url), 'utf8'));
}

function publicRows(rows, kind, policy) {
  const hidden = new Set(policy.suppress[kind]);
  const corrections = policy.corrections?.[kind];
  if (!hidden.size && !corrections) return rows;
  return rows.filter(row => !hidden.has(String(row.id))).map(row => {
    const patch = corrections && Object.hasOwn(corrections, row.id) ? corrections[row.id] : null;
    if (!patch) return row;
    const corrected = { ...row, ...patch, corrected: true };
    if (kind === 'gifts') delete corrected.raw;
    return corrected;
  });
}

export function publicParliament(snapshot, policy) {
  const members = publicRows(snapshot.members, 'members', policy);
  const legislation = publicRows(snapshot.legislation, 'legislation', policy);
  const votes = publicRows(snapshot.votes, 'votes', policy);
  if (members === snapshot.members && votes === snapshot.votes && legislation === snapshot.legislation) return snapshot;
  const people = new Set(members.map(row => row.id));
  const names = new Map(members.map(row => [row.id, row]));
  const hiddenBills = new Set(policy.suppress.legislation);
  const visibleVotes = votes.filter(row => !hiddenBills.has(row.document) && !hiddenBills.has(row.documentSv));
  const voteIds = new Set(visibleVotes.map(row => row.id));
  const ballots = snapshot.ballots.filter(([id, mp]) => voteIds.has(id) && people.has(mp));
  const speeches = snapshot.speeches.filter(row => !row.mpId || people.has(row.mpId)).map(row => {
    const member = names.get(row.mpId);
    return member?.corrected ? { ...row, firstName: member.firstName, lastName: member.lastName } : row;
  });
  const byId = new Map(visibleVotes.map(row => [row.id, row]));
  const matters = legislation.map(row => {
    const ids = row.voteIds.filter(id => voteIds.has(id));
    return { ...row, voteIds: ids, amendmentCount: ids.filter(id => byId.get(id).isAmendment).length };
  });
  const speechCounts = new Map();
  for (const speech of speeches) speechCounts.set(speech.session, (speechCounts.get(speech.session) || 0) + 1);
  const sessions = snapshot.sessions.map(row => ({ ...row, voteIds: row.voteIds.filter(id => voteIds.has(id)),
    speechCount: speechCounts.get(row.id) || 0 }));
  const indexes = buildIndexes({ members, speeches, ballots: ballots.map(([voteId, mpId, party, choice]) =>
    ({ voteId, mpId, party, choice })) });
  const parties = Object.values(indexes.parties).sort((a, b) => b.stats.votes - a.stats.votes);
  const counts = { ...snapshot.metadata.counts, members: members.length, votes: visibleVotes.length,
    amendments: visibleVotes.filter(vote => vote.isAmendment).length, legislation: matters.length,
    speeches: speeches.length, ballots: ballots.length, parties: parties.length };
  const metadata = { ...snapshot.metadata, counts, editorial: true, latest: { ...snapshot.metadata.latest,
    vote: visibleVotes[0]?.date || '', matter: matters[0]?.latestDate || '', speech: speeches[0]?.date || '' } };
  return { ...snapshot, metadata, members: members.map(row => indexes.members[row.id]), votes: visibleVotes,
    legislation: matters, ballots, speeches, sessions, parties };
}

export function publicProfiles(snapshot, policy) {
  if (!policy.suppress.members.length) return snapshot;
  return { ...snapshot, members: Object.fromEntries(Object.entries(snapshot.members)
    .filter(([id]) => !policy.suppress.members.includes(id))) };
}

export function publicInfluence(snapshot, policy) {
  const output = { ...snapshot };
  for (const key of ['gifts', 'interests', 'lobbying']) {
    output[key] = publicRows(snapshot[key], key, policy);
    if (key !== 'lobbying' && policy.suppress.members.length) {
      output[key] = output[key].filter(row => !policy.suppress.members.includes(row.mpId));
    }
  }
  const memberCorrections = policy.corrections?.members;
  if (memberCorrections) {
    for (const key of ['gifts', 'interests']) {
      output[key] = output[key].map(row => {
        const correction = memberCorrections[row.mpId];
        if (!correction) return row;
        const [first, ...last] = row.mpName.split(' ');
        return { ...row, mpName: [correction.firstName ?? first, correction.lastName ?? last.join(' ')].join(' ') };
      });
    }
  }
  if (output.gifts === snapshot.gifts && output.interests === snapshot.interests &&
      output.lobbying === snapshot.lobbying) return snapshot;
  const targetIds = new Set(output.lobbying.flatMap(row => row.targetIds));
  output.targets = snapshot.targets.filter(row => targetIds.has(row.id));
  output.counts = {
    gifts: output.gifts.length,
    giftValue: Math.round(output.gifts.reduce((sum, row) => sum + (row.amount ?? 0), 0)),
    interests: output.interests.filter(row => row.declared).length,
    lobbying: output.lobbying.reduce((sum, row) => sum + row.targetIds.length, 0),
    lobbyingTopics: output.lobbying.length,
    actors: new Set(output.lobbying.map(row => row.companyId)).size
  };
  return output;
}

// Bind approvals to the complete text, including translations and source links.
export function reviewKey(record) {
  return createHash('sha256').update(JSON.stringify(record)).digest('hex') + '.json';
}

export function reviewFields(policy, key) {
  const review = policy.reviews[key];
  return { ai_generated: true, human_reviewed: Boolean(review),
    reviewer: review?.reviewer ?? null, reviewed_at: review?.reviewed_at ?? null };
}

export function publicInsights(index, policy) {
  const hidden = new Set(policy.suppress.ai);
  for (const [id, programme] of Object.entries(index.programmes || {})) {
    const key = reviewKey([id, programme.textHash, programme.tags]);
    if (hidden.has('programmes:' + id) || hidden.has(key)) {
      delete index.programmes[id];
      continue;
    }
    Object.assign(programme, reviewFields(policy, key), { review_key: key });
  }
  for (const [kind, entries] of Object.entries(index.records)) {
    for (const [id, entry] of Object.entries(entries)) {
      if (hidden.has(kind + ':' + id) || hidden.has(entry.file) || policy.suppress[kind]?.includes(id) || policy.corrections?.[kind]?.[id]) {
        delete entries[id];
        continue;
      }
      Object.assign(entry, reviewFields(policy, entry.file));
    }
  }
  return index;
}
