import assert from 'node:assert/strict';
import test from 'node:test';
import { groupHomeVotes, homeVoteCards } from '../home-overview.js';

const ballot = (id, document, question = '') => ({
  id, document, question, date: '2026-12-02T14:10:00+02:00',
  title: 'Hallituksen esitys eduskunnalle testilaiksi',
  yes: 90, no: 78, abstain: 0, absent: 31
});

test('homepage only groups consecutive votes on a known bill within one sitting', () => {
  const votes = [
    ballot('2026-122-9', 'HE 18/2026 vp'),
    ballot('2026-122-8', 'HE 18/2026 vp'),
    ballot('2026-122-7', 'HE 30/2026 vp'),
    ballot('2026-122-6', 'HE 18/2026 vp'),
    ballot('2026-121-3', 'HE 18/2026 vp'),
    ballot('2026-121-2', 'PTK 121/2026 vp'),
    ballot('2026-121-1', 'PTK 121/2026 vp')
  ];
  assert.deepEqual(groupHomeVotes(votes).map(group => group.map(vote => vote.id)), [
    ['2026-122-9', '2026-122-8'], ['2026-122-7'], ['2026-122-6'], ['2026-121-3'], ['2026-121-2'], ['2026-121-1']
  ]);
});

test('the card leads with an explicit approval vote but retains the other roll calls', () => {
  const amendment = { ...ballot('2026-122-9', 'HE 18/2026 vp', 'Mietintö JAA / vastaehdotus EI'), yes: 105 };
  const finalVote = ballot('2026-122-8', 'HE 18/2026 vp', 'Lakiehdotuksen hyväksyminen JAA / hylkääminen EI');
  const html = homeVoteCards([amendment, finalVote], 'en');
  assert.match(html, /data-home-vote="2026-122-8"/);
  assert.match(html, /<dt>yes<\/dt><dd>90<\/dd>/);
  assert.match(html, /<dt>abstained<\/dt><dd>0<\/dd>/);
  assert.match(html, /<details class="home-related-votes">[\s\S]+href="#\/votes\/2026-122-9"/u);
  assert.doesNotMatch(html, /<dd>105<\/dd>/);
});
