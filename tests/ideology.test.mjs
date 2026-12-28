import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildIdeology } from '../etl/pipelines/ideology.mjs';
import { ideologyProfile } from '../ideology-app.js';

const member = (id, party) => ({ id, party, firstName: 'Edustaja', lastName: id });
const event = (id, date = '2024-01-01') => ({ id, date, document: 'HE 1/2024 vp' });
const person = (output, id) => output.members.find(row => row.mp_id === id);

test('party discipline follows the vote-time group and omits unresolved lines', () => {
  const members = [member('switch', 'sd'), member('a', 'kok'), member('b', 'kok'), member('c', 'sd'), member('d', 'sd')];
  const output = buildIdeology({
    members,
    votes: [event('before'), event('after', '2024-05-01'), event('tie', '2024-06-01'), event('absent'), event('no-line')],
    ballots: [
      ['before', 'switch', 'kok', 'no'], ['before', 'a', 'kok', 'yes'], ['before', 'b', 'kok', 'yes'],
      { voteId: 'after', mpId: 'switch', party: 'sd', choice: 'yes' },
      ['after', 'c', 'sd', 'no'], ['after', 'd', 'sd', 'no'], ['after', 'a', 'kok', 'yes'],
      ['tie', 'switch', 'sd', 'yes'], ['tie', 'c', 'sd', 'no'], ['tie', 'd', 'sd', 'abstain'],
      ['absent', 'switch', 'sd', 'absent'], ['absent', 'c', 'sd', 'no'], ['absent', 'd', 'sd', 'no'],
      ['no-line', 'switch', 'sd', 'yes'], ['no-line', 'c', 'sd', 'abstain'], ['no-line', 'd', 'sd', 'abstain']
    ]
  });
  const personStats = person(output, 'switch');
  assert.equal(personStats.total_eligible_votes, 2);
  assert.equal(personStats.rebel_vote_count, 2);
  assert.equal(personStats.discipline_pct, 0);
  assert.deepEqual(personStats.recent_rebellions.map(({ vote_id, party, mp_vote, party_majority }) =>
    [vote_id, party, mp_vote, party_majority]), [['after', 'sd', 'Jaa', 'Ei'], ['before', 'kok', 'Ei', 'Jaa']]);
});

test('map filters the minority share, gives unobserved MPs no coordinates, and computes pair agreement from shared votes', () => {
  const members = Array.from({ length: 22 }, (_, i) => member(String(i), 'kok'));
  const votes = ['boundary', 'below', 'reverse'].map(id => event(id));
  const ballots = [
    ...members.slice(0, 20).map(({ id }, i) => ['boundary', id, 'kok', i === 0 ? 'no' : 'yes']),
    ...members.slice(0, 21).map(({ id }, i) => ['below', id, 'kok', i === 20 ? 'no' : 'yes']),
    ...members.slice(0, 20).map(({ id }, i) => ['reverse', id, 'kok', i === 0 || i === 1 ? 'yes' : 'no']),
    ['reverse', '20', 'kok', 'abstain'],
    ['reverse', '21', 'kok', 'absent']
  ];
  const options = { minCommon: 2 };
  const output = buildIdeology({ members, votes, ballots }, options);
  assert.equal(output.coverage.mapVotes, 2);
  assert.equal(output.coverage.mappedMembers, 20);
  assert.deepEqual([person(output, '20').x, person(output, '21').y], [null, null]);
  assert.deepEqual(person(output, '0').farthest_mps[0], { mp_id: '10', shared_votes: 2, agreement_pct: 0 });
  assert.equal(person(output, '0').closest_mps[0].agreement_pct, 50);
  assert.equal(person(output, '0').closest_mps[0].mp_id, '1');
  assert.notEqual(person(output, '0').x, person(output, '2').x);
  assert.ok(output.method.explainedVariancePct.every(value => value > 0));
  assert.deepEqual(output, buildIdeology({
    members: [...members].reverse(), votes: [...votes].reverse(), ballots: [...ballots].reverse()
  }, options));
});

test('cross-bloc evidence requires a shared majority position and an opposing group', () => {
  const members = [member('a', 'kok'), member('b', 'sd'), member('c', 'vas'), member('d', 'erk')];
  const votes = [event('mix'), event('early', '2023-06-20'), event('same'), event('independent'), event('ordinary')];
  const ballot = (vote, choices) => members.map((mp, i) => [vote, mp.id, mp.party, choices[i]]);
  const output = buildIdeology({
    members, votes, ballots: [
      ...ballot('mix', ['yes', 'yes', 'no', 'no']),
      ...ballot('early', ['yes', 'yes', 'no', 'no']),
      ...ballot('same', ['yes', 'yes', 'yes', 'yes']),
      ...ballot('independent', ['yes', 'yes', 'yes', 'no']),
      ...ballot('ordinary', ['yes', 'no', 'no', 'no'])
    ]
  });
  assert.deepEqual(output.unusual_votes, [{
    vote_id: 'mix', matter_id: 'HE 1/2024 vp', date: '2024-01-01',
    yes: { government: ['kok'], opposition: ['sd'] },
    no: { government: [], opposition: ['vas'] }
  }]);
  assert.equal(person(output, 'd').discipline_pct, null);
});

test('profile renders source vote links and escapes names and titles', () => {
  const members = [member('a', 'kok'), member('b', 'kok'), { ...member('c', 'kok'), lastName: '<script>c' }];
  const votes = [{ ...event('1/2'), title: '<em>Lakiesitys</em>' }];
  const ballots = [['1/2', 'a', 'kok', 'no'], ['1/2', 'b', 'kok', 'yes'], ['1/2', 'c', 'kok', 'yes']];
  const data = buildIdeology({ members, votes, ballots }, { minCommon: 1 });
  const html = ideologyProfile('a', data, { members, votes });
  assert.match(html, /Ryhmäkuri ja äänestysvertailu/u);
  assert.match(html, /#\/votes\/1%2F2/u);
  assert.match(html, /&lt;em&gt;Lakiesitys&lt;\/em&gt;/u);
  assert.match(html, /Edustaja &lt;script&gt;c/u);
  assert.doesNotMatch(html, /<em>Lakiesitys<\/em>/u);
  assert.equal(ideologyProfile('missing', data, { members, votes }), '');
});
