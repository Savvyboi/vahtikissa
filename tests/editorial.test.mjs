import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePolicy, publicParliament, publicInsights, reviewKey } from '../etl/lib/editorial.mjs';
import { validateVoteChanges } from '../scripts/lib.mjs';
import { verifiedAnswers } from '../etl/lib/election-identities.mjs';

const policy = () => ({
  suppress: { members: [], votes: [], legislation: [], ai: [], interests: [], gifts: [], lobbying: [] },
  corrections: {}, reviews: {}
});

test('a removed bill drops its divisions and ballots, and a correction retains the official ID', () => {
  const data = {
    metadata: {}, members: [{ id: '1', party: 'a', lastName: 'Old' }],
    legislation: [{ id: 'A', voteIds: ['v1'] }, { id: 'B', voteIds: ['v2'] }],
    votes: [{ id: 'v1', document: 'A' }, { id: 'v2', document: 'B' }],
    ballots: [['v1', '1', 'a', 'yes'], ['v2', '1', 'a', 'no']],
    sessions: [{ id: 's', voteIds: ['v1', 'v2'] }], speeches: []
  };
  const edit = policy();
  edit.suppress.legislation.push('A');
  edit.corrections.members = { 1: { lastName: 'New' } };
  const result = publicParliament(data, parsePolicy(JSON.stringify(edit)));
  assert.deepEqual(result.sessions[0].voteIds, ['v2']);
  assert.deepEqual(result.ballots, [data.ballots[1]]);
  assert.equal(result.members[0].lastName, 'New');
  assert.equal(result.members[0].stats.votes, 1);
  assert.equal(data.members[0].lastName, 'Old');
  edit.corrections.members[1].id = '2';
  assert.throws(() => parsePolicy(JSON.stringify(edit)), /Invalid editorial correction/u);
});

test('an unchanged roll call passes and swapped votes or abstentions are flagged', () => {
  const vote = { id: 'v', question: 'JAA / EI', total: 4, abstain: 0 };
  const ballots = ['yes', 'yes', 'no', 'no'].map((choice, i) => ['v', String(i), 'p', choice]);
  const previous = { votes: [vote], ballots };
  validateVoteChanges(previous, previous);
  assert.throws(() => validateVoteChanges(previous, { votes: [vote], ballots: ballots.toReversed()
    .map((row, i) => [row[0], String(i), row[2], row[3]]) }), /roll call choices/u);
  assert.throws(() => validateVoteChanges(previous, { votes: [{ ...vote, abstain: 3 }], ballots }), /abstentions/u);
});

test('questionnaire publication ignores historical MP links and excludes free text', () => {
  const answers = { questions: [{ id: 1 }], entries: [
    { districtId: 2, number: 68, mpId: '4', candidateId: 1, answers: { 1: 5, 2: 'text' } }
  ] };
  const election = { candidates: [{ id: '02030068' }] };
  const members = [{ id: '4' }, { id: '5' }];
  assert.deepEqual(verifiedAnswers(answers, election, members, {}).entries, []);
  const result = verifiedAnswers(answers, election, members, { '2023:020068': { mpId: '5' } });
  assert.equal(result.entries[0].mpId, '5');
  assert.deepEqual(result.entries[0].answers, { 1: 5 });
});

test('programme approval expires when its text changes', () => {
  const edit = policy();
  const programme = { textHash: 'first', tags: [] };
  edit.reviews[reviewKey(['p', 'first', []])] = { human_reviewed: true, reviewer: 'Editor', reviewed_at: '2026-01-01T00:00:00Z' };
  const index = { programmes: { p: programme }, records: {} };
  assert.equal(publicInsights(index, edit).programmes.p.human_reviewed, true);
  programme.textHash = 'second';
  assert.equal(publicInsights(index, edit).programmes.p.human_reviewed, false);
});
