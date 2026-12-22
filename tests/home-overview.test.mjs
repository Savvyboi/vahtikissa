import assert from 'node:assert/strict';
import test from 'node:test';
import { groupHomeVotes, homeStats, homeVoteCards } from '../home-overview.js';

test('coverage labels agree with the counts in all three languages', () => {
  const labels = (count, lang) => {
    const html = homeStats({ votes: count, members: count, speeches: count, legislation: count, amendments: count }, lang);
    return [...html.matchAll(/<span>([^<]+)<\/span>/gu)].map(match => match[1]);
  };
  assert.deepEqual(labels(1, 'fi'), ['äänestys', 'kansanedustaja', 'puheenvuoro', 'lakiasia', 'muutosehdotus']);
  assert.deepEqual(labels(1, 'sv'), ['omröstning', 'ledamot', 'anförande', 'riksdagsärende', 'ändringsförslag']);
  assert.deepEqual(labels(1, 'en'), ['vote', 'MP', 'speech', 'legislative matter', 'amendment']);
  for (const n of [0, 2, 219]) {
    assert.deepEqual(labels(n, 'fi'), ['äänestystä', 'kansanedustajaa', 'puheenvuoroa', 'lakiasiaa', 'muutosehdotusta']);
    assert.deepEqual(labels(n, 'sv'), ['omröstningar', 'ledamöter', 'anföranden', 'riksdagsärenden', 'ändringsförslag']);
    assert.deepEqual(labels(n, 'en'), ['votes', 'MPs', 'speeches', 'legislative matters', 'amendments']);
  }
});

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

test('plural approval votes accept both JA and JAA without changing the source question', () => {
  for (const word of ['JA', 'JAA']) {
    const question = `Lakiehdotusten hyväksyminen ${word} / hylkääminen EI`;
    const html = homeVoteCards([
      ballot('2026-122-9', 'HE 210/2026 vp', 'Mietintö JAA / vastaehdotus EI'),
      ballot('2026-122-8', 'HE 210/2026 vp', question)
    ], 'fi');
    assert.match(html, /data-home-vote="2026-122-8"/);
    assert.ok(html.includes(question));
  }
});
