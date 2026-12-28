import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAttendance, helsinkiTimestamp, voteAnomaly } from '../etl/pipelines/attendance.mjs';
import { attendanceContext, voteBadges, voteFlags } from '../attendance.js';
import { normalizeMatter } from '../scripts/sync-data.mjs';
import { parliamentChunks, attachAnalytics } from '../scripts/build-parliament-data.mjs';
import { createParliamentLoader } from '../parliament-data.js';

const fi = label => label;
const vote = { id: 'v1', document: 'he 1/2025', date: '2025-07-12T19:00:00Z', yes: 54, no: 44, abstain: 1 };

test('Helsinki offsets preserve the instant across both DST boundaries and midnight', () => {
  for (const [source, expected] of [
    ['2025-03-30T00:59:59.999Z', '2025-03-30T02:59:59.999+02:00'],
    ['2025-03-30T01:00:00Z', '2025-03-30T04:00:00.000+03:00'],
    ['2025-10-26T00:30:00Z', '2025-10-26T03:30:00.000+03:00'],
    ['2025-10-26T01:30:00Z', '2025-10-26T03:30:00.000+02:00'],
    ['2025-12-31T23:15:00+00:00', '2026-01-01T01:15:00.000+02:00']
  ]) assert.equal(helsinkiTimestamp(source), expected);
  for (const input of ['2025-01-01', '2025-07-12T23:15', 'invalid', null]) assert.equal(helsinkiTimestamp(input), null);
});

test('thresholds are inclusive at 22:00 and ten votes, exclusive at 06:00 and 100 present', () => {
  const record = voteAnomaly(vote);
  assert.deepEqual(record.flags, ['LATE_NIGHT', 'LOW_ATTENDANCE', 'CLOSE_VOTE']);
  assert.equal(record.present_count, 99);
  assert.equal(record.matter_id, 'HE 1/2025 vp');
  assert.match(voteBadges({ ...vote, anomaly: record }, fi), /Yöäänestys · 22:00/);
  for (const [date, late] of [['21:59', false], ['22:00', true], ['05:59', true], ['06:00', false]]) {
    const event = voteAnomaly({ ...vote, yes: 55, startsAt: '2025-01-02T' + date + ':00+02:00' });
    assert.deepEqual(event.flags, late ? ['LATE_NIGHT'] : []);
  }
  assert.deepEqual(voteFlags({ anomaly: voteAnomaly({ ...vote, yes: 0, no: 0, abstain: 0 }) }), ['NO_VOTES']);
  assert.throws(() => voteAnomaly({ ...vote, yes: null }), /Invalid vote tally/);
});

test('attendance uses recorded votes, historical terms and the exact Speaker role', () => {
  const members = ['1', '2', '3'].map(id => ({ id, stats: { votes: 4, yes: 1, no: 0, abstain: 1 } }));
  const profiles = { members: {
    1: { government: { fi: [{ from: '2025-07-11', to: '2025-07-12' }] },
      bodies: { fi: [{ role: 'Ensimmäinen varapuhemies', from: '2025-01-01' }] } },
    2: { government: { fi: [] }, bodies: { fi: [{ role: 'Puhemies', from: '2025-07-13' }] } }
  } };
  const result = buildAttendance({ members, votes: [vote, { ...vote, id: 'v2', date: '2025-07-12T23:01:00Z' }] }, profiles);
  const [former, speaker, unknown] = result.members;
  assert.equal(former.attendance_pct, 50);
  assert.equal(former.minister_days, 1);
  assert.equal(former.is_speaker, false);
  assert.equal(former.is_minister, false);
  assert.equal(speaker.is_speaker, true);
  assert.equal(unknown.is_minister, null);
  assert.match(attendanceContext({ attendance: speaker }, fi, true), /Puhemies ei äänestä/);
  assert.match(attendanceContext({ attendance: former }, fi), /Ministerinä · 1 äänestyspäivä/);
});

test('first signatories use canonical IDs, deduplicate translations and preserve the recorded party', () => {
  const normalize = type => normalizeMatter({ valtiopaivaasia: {
    eduskuntatunnus: { fi: type + ' 1/2026 vp' },
    ensimmainenAllekirjoittaja: {
      fi: [{ henkilonro: '0970', eduskuntaryhma: 'KOK' }, { henkilonro: '' }],
      sv: [{ henkilonro: '970', eduskuntaryhma: 'Saml' }, { henkilonro: '0003' }]
    }
  } });
  for (const type of ['KK', 'TAA']) assert.deepEqual(normalize(type).firstSignatories, [{ mpId: '970', party: 'kok' }, { mpId: '3' }]);
  assert.equal(normalize('HE').firstSignatories, undefined);
});

test('map data loads only on its route and MP details only include that MP', async () => {
  const members = [{ id: '1', party: 'kok' }, { id: '2', party: 'sd' }];
  const raw = { metadata: { generatedAt: 'stamp' }, votes: [vote], members, sessions: [], ballots: [], speeches: [], legislation: [], parties: [] };
  const chunks = parliamentChunks(raw);
  const rows = { members: members.map(member => ({ mp_id: member.id })) };
  attachAnalytics(chunks, { ...rows, votes: [voteAnomaly(vote)] }, rows, { ...rows, parties: [{ party: 'kok' }, { party: 'sd' }] });
  const requests = [];
  const loader = createParliamentLoader(async url => {
    const file = url.split('/').at(-1).split('?')[0];
    requests.push(file);
    return structuredClone(chunks.get(file));
  });
  const home = await loader.loadRoute({ page: 'overview' }, 'full');
  assert.equal(home.ideology, undefined);
  assert.equal(home.votes[0].anomaly.present_count, 99);
  assert.equal(raw.votes[0].anomaly, undefined);
  const detail = await loader.loadRoute({ page: 'members', id: '1' }, 'full');
  assert.deepEqual(detail.ideology.members, [{ mp_id: '1' }]);
  assert.deepEqual(detail.rhetoric.parties, [{ party: 'kok' }]);
  assert.deepEqual(requests, ['overview.json', 'core.json', 'member-0.json']);
  const map = await loader.loadRoute({ page: 'analyysi', id: 'ideologia' }, 'simple');
  assert.deepEqual(map.ideology, rows);
  assert.equal(requests.at(-1), 'ideology-rebellion.json');
});
