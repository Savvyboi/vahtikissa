import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { scoreVoteMatch, voteValue } from '../participation-tools-data.js';
import { separatePoints, support } from '../vote-match-charts.js';
import { quizContent, quizVoteIds } from '../vote-match-questions.js';
import { topGroups, strongestSplit } from '../vote-match.js';

const answers = { first: 'yes', second: 'no', third: 'neutral', fourth: 'yes', ignored: 'skip' };
const members = [{ id: '1', party: 'kok' }, { id: '2', party: 'sd' }];
const ballots = Object.fromEntries([
  ['first', 'yes', 'no'], ['second', 'yes', 'no'], ['third', 'no', 'yes'], ['fourth', 'absent', 'abstain']
].map(([key, a, b]) => [key, [
  { mpId: '1', party: 'r', choice: a }, { mpId: '2', party: 'sd', choice: b },
  { mpId: '3', party: 'r', choice: 'no' }, { mpId: '4', party: 'r', choice: 'no' }
]]));

test('vote match uses weighted absolute distance, no votes for skipped or missing records', () => {
  const options = { stars: { first: true, ignored: true } };
  const scores = scoreVoteMatch(answers, ballots, members, options);
  assert.equal(scores.answered, 4);
  assert.deepEqual(scores.members.map(row => [row.id, row.weight, row.earned]), [['1', 4, 2.5], ['2', 4, 1.5]]);
  const neutral = scoreVoteMatch(answers, ballots, members, { ...options, neutralAbsences: true });
  assert.deepEqual(neutral.members.map(row => [row.id, row.weight, row.earned]), [['1', 5, 3], ['2', 5, 2]]);
  assert.equal(voteValue(undefined, true), null);
  assert.equal(voteValue('tie', true), null);
  assert.equal(voteValue('other', true), null);
});

test('scoping MPs to a district preserves nationwide majority, historical group and split', () => {
  const scores = scoreVoteMatch(answers, ballots, members.slice(0, 1));
  assert.equal(scores.members[0].party, 'kok');
  assert.equal(scores.members[0].groups.first, 'r');
  assert.equal(scores.members[0].positions.first, 'yes');
  assert.equal(scores.parties.find(row => row.id === 'r').positions.first, 'no');
  assert.deepEqual(strongestSplit([{ id: 'first' }], scores, 'r').counts, { yes: 1, no: 2 });
  assert.equal(strongestSplit([{ id: 'third' }], scores, 'r'), undefined);
  const tie = { earned: 3, weight: 4, compared: 3 };
  assert.equal(topGroups([tie, tie, { ...tie, earned: 2 }]).length, 2);
  assert.deepEqual(topGroups([]), []);
});

test('radar and map use the same weights and preserve gaps without comparable votes', () => {
  const selected = [{ id: 'first', topic: 0 }, { id: 'second', topic: 0 }, { id: 'third', topic: 6 }];
  const profile = support(answers, selected, { stars: { first: true } });
  assert.equal(profile.x, 2 / 3);
  assert.equal(profile.y, .5);
  assert.deepEqual(profile.radar, [2 / 3, null, null, null, null, null, .5, null]);
  for (const x of [0, .5, 1]) {
    const cells = separatePoints(Array(215).fill({ x, y: x }));
    assert.equal(new Set(cells.map(String)).size, cells.length);
    assert.ok(cells.every(([cx, cy]) => cx >= 12 && cx <= 516 && cy >= 12 && cy <= 444));
  }
});

test('every curated question is a distinct substantive division with bill and vote links in all languages', async () => {
  const { votes } = JSON.parse(await readFile(new URL('../data/parliament.json', import.meta.url), 'utf8'));
  for (const lang of ['fi', 'sv', 'en']) {
    const { questions } = quizContent(votes, lang);
    assert.equal(questions.length, quizVoteIds.length);
    assert.equal(new Set(questions.map(q => q.document)).size, questions.length);
    assert.equal(new Set(questions.map(q => q.topic)).size, 8);
    for (const vote of questions) {
      assert.match(vote.question, /hyväksyminen|yleissopimuksen irtisanominen/iu);
      assert.match(vote.documentUrl, /eduskunta\.fi\//u);
      assert.ok(vote.resultUrl.endsWith(vote.id));
      assert.ok(vote.yesMeaning && vote.noMeaning && vote.headline.endsWith('?'));
    }
    assert.equal(quizContent([{ ...questions[0], document: 'wrong proposal' }], lang).questions.length, 0);
  }
});
