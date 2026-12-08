import assert from 'node:assert/strict';
import test from 'node:test';
import { parliamentChunks } from '../scripts/build-parliament-data.mjs';
import { defineColumn } from '../participation-tools-copy.js';
import {
  catalogueColumns, catalogueJoins, catalogueRows, helsinkiDay, parliamentResource,
  reportColumns, reportSpeeches, reportVotes, scoreVoteMatch
} from '../participation-tools-data.js';

const members = ['1', '2', '3'].map(id => ({ id }));
const ballot = (mpId, party, choice) => ({ mpId, party, choice });

test('vote match counts comparable votes and uses recorded group majorities', () => {
  const votes = {
    one: [ballot('1', 'a', 'yes'), ballot('2', 'a', 'no'), ballot('3', 'b', 'yes')],
    two: [ballot('1', 'a', 'no'), ballot('2', 'a', 'abstain'), ballot('3', 'b', 'no')],
    three: [ballot('1', 'b', 'yes'), ballot('2', 'a', 'yes'), ballot('3', 'b', 'absent')],
    four: [ballot('1', 'b', 'absent'), ballot('2', 'a', 'yes'), ballot('3', 'b', 'yes')]
  };
  const result = scoreVoteMatch({ one: 'yes', two: 'no', three: 'yes', four: 'no', five: 'skip' }, votes, members);
  assert.equal(result.answered, 4);
  assert.equal(result.minimum, 3);
  assert.deepEqual(result.members.map(({ id, matches, compared }) => [id, matches, compared]), [
    ['1', 3, 3], ['3', 2, 3], ['2', 1, 3]
  ]);
  assert.deepEqual(result.parties.map(({ id, matches, compared }) => [id, matches, compared]), [
    ['b', 3, 4], ['a', 2, 3]
  ]);
  assert.equal(result.parties[1].positions.one, 'tie');
  assert.throws(() => scoreVoteMatch({ one: 'no' }, { one: [votes.one[0], votes.one[0]] }, members), /Duplicate ballot/);
  assert.throws(() => scoreVoteMatch({ one: 'no' }, {}, members), /Missing roll call/);
});

test('report scopes use Helsinki dates and group membership at the event', () => {
  const date = '2025-12-31T23:12:53Z';
  const data = { votes: [
    { id: 'v1', date, year: '2025', sessionNumber: '1', document: 'HE 1/2025 vp', title: 'Evidence' },
    { id: 'v2', date, year: '2025', sessionNumber: '1', title: 'Evidence' }
  ] };
  const filters = { from: '2026-01-01', to: '2026-01-01', party: 'a', mpId: '1', lang: 'en', query: 'evidence' };
  const rows = reportVotes(data, filters, { ballots: [
    { voteId: 'v1', ...ballot('1', 'a', 'yes') }, { voteId: 'v2', ...ballot('1', 'b', 'no') }
  ] });
  assert.equal(helsinkiDay(date), '2026-01-01');
  assert.deepEqual(Object.keys(rows[0]), reportColumns);
  assert.deepEqual(rows.map(({ id, date, sessionId, party, choice, yes }) => [id, date, sessionId, party, choice, yes]), [
    ['v1', '2026-01-01', '2025-1', 'a', 'yes', 1]
  ]);
  const groups = reportVotes(data, { ...filters, mpId: '' }, { partyVotes: { v1: { a: { no: 8 } } } });
  assert.deepEqual(groups.map(({ party, choice, no }) => [party, choice, no]), [['a', '', 8]]);
  const speech = { id: 's1', date, mpId: '1', party: 'a', session: '2025-1', documents: [{ label: 'HE 1/2025 vp' }] };
  const speechRows = reportSpeeches([speech], { ...filters, query: 'HE 1/2025 vp' });
  assert.deepEqual(speechRows.map(({ id, sourceUrl }) => [id, sourceUrl]), [
    ['s1', 'https://www.eduskunta.fi/asiat-ja-aanestykset/valtiopaivaasiat/HE%201%2F2025%20vp']
  ]);
});

test('download rows and joins share stable keys with Parliament browser shards', async () => {
  const raw = {
    metadata: { generatedAt: '2026-09-10T00:00:00Z' },
    votes: [{ id: 'v1', date: '2025-08-03' }, { id: 'v2', year: '2026' }, { id: 'v3' },
      { id: 'v4', year: '2025', date: '2025-12-31T23:12:53Z' }],
    ballots: [['v1', '1', 'a', 'yes'], ['v3', '2', 'b', 'no'], { voteId: 'v2', ...ballot('3', 'b', 'absent') },
      ['v4', '2', 'b', 'yes']],
    members, sessions: [], speeches: [], legislation: [], parties: []
  };
  const chunks = parliamentChunks(raw);
  assert.deepEqual(chunks.get('ballots-2025.json').ballots, [['v1', '1', 'a', 'yes']]);
  assert.deepEqual(chunks.get('ballots-2026.json').ballots, [['v2', '3', 'b', 'absent'], ['v4', '2', 'b', 'yes']]);
  assert.equal(chunks.has('ballots-undefined.json'), false);
  assert.equal(chunks.get('ballots-2025.json').snapshot, raw.metadata.generatedAt);
  const rows = await catalogueRows('votes', {
    ...raw, votes: [{ ...raw.votes[0], year: '2025', sessionNumber: '1', document: 'HE 1/2025 vp' }]
  });
  assert.deepEqual(Object.keys(rows[0]), catalogueColumns.votes);
  assert.equal(rows[0].sessionId, '2025-1');
  for (const [table, columns] of Object.entries(catalogueColumns)) {
    assert.ok(catalogueJoins[table].length > 0);
    for (const language of ['fi', 'sv', 'en']) for (const column of columns) {
      assert.equal(typeof defineColumn(column, language), 'string');
    }
  }
  await assert.rejects(parliamentResource(raw, 'ballots-2025', async () => ({ snapshot: 'stale' })), /snapshots differ/);
});
