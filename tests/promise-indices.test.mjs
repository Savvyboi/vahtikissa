import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { buildPromiseIndices, expectedVote, indexResult, reviewedVoteIds } from '../promise-indices.js';
import { hydrateBallots } from '../app-utils.js';

test('answer directions follow the reviewed yes or no option', () => {
  assert.deepEqual([1, 2, 3, 4, 5, null, 6].map(answer => expectedVote(answer, 'no')),
    ['yes', 'yes', null, 'no', 'no', null, null]);
  assert.equal(expectedVote(4, 'yes'), 'yes');
  assert.deepEqual(indexResult([{ match: null }]), { matching: 0, compared: 0, score: null });
});

test('only unambiguous records with matching documents and eligible ballots can contribute to indices', () => {
  const first = { voteId: 'v1', document: 'p1', supportVote: 'yes' };
  const second = { voteId: 'v2', document: 'p2', supportVote: 'no' };
  const evidence = {
    comparisons: [{ ...first, questionId: 7, agreeVote: 'yes' }, { ...second, questionId: 8, agreeVote: 'no' }],
    consistencyPairs: [{ votes: [first, second] }]
  };
  const answers = { questions: [{ id: 7 }, { id: 8 }], entries: [{ mpId: '1', answers: { 7: 5, 8: 3 } }] };
  const data = { members: [{ id: '1' }, { id: '2' }], votes: [{ id: 'v1', document: 'p1' }, { id: 'v2', document: 'p2' }] };
  const ballots = new Map([
    ['v1', [{ voteId: 'v1', mpId: '1', choice: 'yes' }, { voteId: 'v1', mpId: '2', choice: 'yes' }, { voteId: 'v1', mpId: '2', choice: 'no' }]],
    ['v2', [{ voteId: 'v2', mpId: '1', choice: 'no' }, { voteId: 'v2', mpId: '2', choice: 'absent' }]]
  ]);
  const [firstResult, secondResult] = buildPromiseIndices(evidence, answers, data, ballots);
  assert.deepEqual(firstResult.promise, { matching: 1, compared: 1, score: 1 });
  assert.deepEqual(firstResult.consistency, { matching: 1, compared: 1, score: 1 });
  assert.equal(secondResult.promise.score, null);
  assert.equal(secondResult.consistency.score, null);
  assert.equal(secondResult.comparisons[0].actual, null);
  data.votes[0].document = 'revised';
  const [changed] = buildPromiseIndices(evidence, answers, data, ballots);
  assert.equal(changed.promise.score, null);
  assert.equal(changed.consistency.score, null);
});

test('shipped evidence joins to separate Parliament roll calls and sourced candidate answers', async () => {
  const read = async name => JSON.parse(await readFile(new URL('../data/' + name + '.json', import.meta.url), 'utf8'));
  const [evidence, answers, parliament] = await Promise.all(['promise-evidence', 'promise-answers', 'parliament'].map(read));
  const ids = new Set(reviewedVoteIds(evidence));
  const relevant = parliament.ballots.filter(ballot => ids.has(ballot[0] ?? ballot.voteId));
  const ballots = Map.groupBy(hydrateBallots(relevant, parliament.members), ballot => ballot.voteId);
  assert.equal(ballots.size, ids.size);
  const rows = buildPromiseIndices(evidence, answers, parliament, ballots);
  const orpo = rows.find(row => row.member.id === '947');
  assert.equal(orpo.candidate.number, 188);
  assert.deepEqual(orpo.candidate.answers, { 12: 4, 15: 2 });
  assert.deepEqual(orpo.promise, { matching: 1, compared: 2, score: 0.5 });
  assert.deepEqual(orpo.consistency, { matching: 2, compared: 2, score: 1 });
  assert.equal(new Set(answers.entries.map(entry => entry.mpId)).size, answers.entries.length);
  assert.equal(new Set(evidence.partyPromises.map(entry => entry.party)).size, 4);
});
