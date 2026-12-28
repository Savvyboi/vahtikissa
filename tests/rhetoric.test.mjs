import assert from 'node:assert/strict';
import test from 'node:test';
import { buildRhetoric } from '../etl/pipelines/rhetoric.mjs';
import { rhetoricProfile } from '../rhetoric-profile.js';

const members = [{ id: '1', party: 'kok' }, { id: '2', party: 'sd' }];
const speech = (id, mpId, text) => ({ id, mpId, text, date: '2024-01-10T12:00:00+02:00' });
const question = (id, mpId, title) => ({
  id, firstDate: '2024-01-02', title, firstSignatories: [{ mpId, party: 'kok' }]
});
const vote = (id, document, date, fields = {}) => ({
  id, document, date, title: 'Hallituksen esitys tuloverolain muuttamisesta',
  question: 'Lakiehdotuksen hyväksyminen JAA / hylkääminen EI',
  stage: 'Osittain toinen, osittain ainoa käsittely', ...fields
});

test('rhetoric uses real transcripts, Finnish word stems and TF-IDF topic tags', async () => {
  const loadCalls = [];
  const parliament = {
    members,
    speeches: [
      speech('one', '1', 'Terveydenhuollon rahoitus.'),
      speech('two', '1', 'Verotuksen abcverotus.'),
      speech('rare', '1', 'Verotuksen ja mielenterveyden uudistukset.'),
      speech('unmatched', '1', 'Ylimääräverotus.'),
      { ...speech('shard', '2'), textChunk: 0 },
      { ...speech('missing', '2'), textChunk: 0, agenda: 'Verotus' }
    ],
    legislation: [question('KK 5/2024 vp', '1', 'Kirjallinen kysymys terveydenhuollon tilasta')]
  };
  const result = await buildRhetoric(parliament, {
    signatories: {},
    loadChunk: async (id) => {
      loadCalls.push(id);
      return { shard: 'Verotuksen taso.' };
    }
  });
  assert.deepEqual(loadCalls, [0]);
  const [first, second] = result.members;
  assert.deepEqual(first.top_topics.map(topic => [topic.topic_id, topic.speech_count, topic.kk_count]), [
    ['health', 2, 1], ['taxation', 1, 0]
  ]);
  assert.equal(first.top_topics[0].speech_share_pct, 50);
  assert.equal(first.total_words, 9);
  assert.equal(second.speeches_with_text, 1);
  assert.equal(second.total_speeches, 2);
  assert.equal(second.top_topics[0].speech_share_pct, 100);
  assert.deepEqual(result.topics.find(topic => topic.topic_id === 'health').top_speakers, [{ mp_id: '1', speech_count: 2 }]);
});

test('withdrawing from a treaty is distinct from an employment dismissal', async () => {
  const { members: [profile] } = await buildRhetoric({
    members, speeches: [speech('one', '1', 'Työmarkkinoilla muutetaan irtisanomissuojaa.'),
      speech('two', '1', 'Maanpuolustus ja jalkaväkimiinat.')],
    votes: [vote('v', 'HE 56/2025 vp', '2025-06-19', {
      title: 'Esitys jalkaväkimiinojen kieltämisestä tehdyn yleissopimuksen irtisanomiseksi'
    })],
    ballots: [['v', '1', 'kok', 'yes']]
  }, { signatories: {} });
  assert.deepEqual(profile.top_topics.filter(t => t.key_votes.length).map(t => t.topic_id), ['defence']);
});

test('rhetoric connects final bill votes and retains the actual ballot choices', async () => {
  const parliament = {
    members,
    speeches: [speech('one', '1', 'Tuloveron muutokset.')],
    votes: [
      vote('2024-3-1', 'HE 10/2024 vp', '2024-02-01'),
      vote('2024-4-1', 'HE 10/2024 vp', '2024-02-03'),
      vote('2024-3-2', 'HE 11/2024 vp', '2024-02-02'),
      vote('2024-4-2', 'HE 12/2024 vp', '2024-02-03', { question: 'Lausumaehdotuksen hyväksyminen JAA / hylkääminen EI' }),
      vote('2024-5-1', 'HE 13/2024 vp', '2024-02-04', { stage: 'Jatkettu ensimmäinen käsittely' }),
      vote('2024-5-2', 'HE 14/2024 vp', '2024-02-04')
    ],
    ballots: [
      ['2024-3-1', '1', 'kok', 'no'],
      ['2024-4-1', '1', 'kok', 'yes'],
      { voteId: '2024-3-2', mpId: '1', party: 'kok', choice: 'absent' },
      ['2024-4-2', '1', 'kok', 'yes'],
      ['2024-5-1', '1', 'kok', 'yes'],
      ['2024-5-2', '2', 'sd', 'yes']
    ]
  };
  const { members: [profile] } = await buildRhetoric(parliament, { signatories: {} });
  assert.deepEqual(profile.top_topics[0].key_votes.map(({ matter_id, vote, vote_id }) => [matter_id, vote, vote_id]), [
    ['HE 10/2024 vp', 'yes', '2024-4-1'], ['HE 11/2024 vp', 'absent', '2024-3-2']
  ]);
});

test('rhetoric counts first signatories and their source parties without treating open initiatives as rejected', async () => {
  const legislation = [
    question('KK 5/2024 vp', '1', 'Kirjallinen kysymys verotuksen tasosta'),
    { id: 'TAA 1/2024 vp', firstDate: '2024-01-15', decision: 'Hyväksytty' },
    { id: 'TAA 2/2024 vp', firstDate: '2024-03-15', decision: 'Hylätty', firstSignatories: [{ mpId: '1', party: 'ps' }] },
    { id: 'TAA 3/2024 vp', firstDate: '2024-03-15', decision: '', firstSignatories: [{ mpId: '1', party: 'ps' }] },
    { id: 'KK 6/2024 vp', firstDate: '2024-03-16', title: 'Kirjallinen kysymys työehtojen muutoksista' }
  ];
  const result = await buildRhetoric({ members, legislation }, {
    signatories: { matters: { 'TAA 1/2024 vp': [{ mpId: '1', party: 'ps' }, { mpId: '2', party: 'ps' }] } }
  });
  const [profile] = result.members;
  const party = result.parties.find(row => row.party === 'ps');
  assert.deepEqual(profile.months, [{ month: '2024-01', kk: 1, taa: 1 }, { month: '2024-03', kk: 0, taa: 2 }]);
  assert.equal(party.taa_count, 3);
  assert.equal(result.initiatives.kk_count, 2);
  assert.equal(result.coverage.attributed.kk, 1);
  assert.equal(profile.kk_count, 1);
  assert.equal(profile.taa_approved_count, 1);
  assert.equal(profile.taa_approval_pct, 50);
  assert.equal(profile.top_topics[0].speech_share_pct, null);
});

test('profile renders accessible monthly values, source links and escaped titles', async () => {
  const parliament = {
    members,
    speeches: [speech('one', '1', 'Verotuksen muutokset.')],
    legislation: [
      question('KK 1/2024 vp', '1', 'Kysymys verotuksesta'),
      { id: 'TAA 2/2024 vp', firstDate: '2024-03-15', decision: 'Hylätty', firstSignatories: [{ mpId: '1', party: 'kok' }] }
    ],
    votes: [vote('2024-3-1', 'HE 10/2024 vp', '2024-03-15', { title: '<b>Tuloverolain muuttaminen</b>' })],
    ballots: [['2024-3-1', '1', 'kok', 'yes']]
  };
  const data = await buildRhetoric(parliament, { signatories: {} });
  const markup = rhetoricProfile('1', data, parliament);
  assert.match(markup, /href="#\/votes\/2024-3-1"/u);
  assert.match(markup, /&lt;b&gt;Tuloverolain muuttaminen&lt;\/b&gt;/u);
  assert.match(markup, /<th scope="row">helmikuu 2024<\/th><td>0<\/td><td>0<\/td>/u);
  assert.match(markup, /Eduskuntaryhmä KOK/u);
  assert.match(markup, /Eduskunnan avoin data/u);
  assert.match(markup, /Aineisto päättyy ennen vuoden 2027 vaaleja/u);
  assert.doesNotMatch(markup, /<b>Tuloverolain/u);
  data.coverage.lastInitiative = '2027-03-15';
  const extendedMarkup = rhetoricProfile('1', data, parliament);
  assert.match(extendedMarkup, /rhetoric-month rhetoric-pre-election/u);
  assert.match(extendedMarkup, /maaliskuu 2027 <small>Ennen vaaleja<\/small>/u);
});
