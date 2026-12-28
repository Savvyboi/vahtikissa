import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAttendance, helsinkiTimestamp, voteAnomaly } from '../etl/pipelines/attendance.mjs';
import { participation, participationVotes } from '../attendance.js';

test('timestamps preserve Helsinki offsets across EET and EEST', () => {
  assert.equal(helsinkiTimestamp('2026-01-15T20:30:00Z'), '2026-01-15T22:30:00.000+02:00');
  assert.equal(helsinkiTimestamp('2026-07-15T19:30:00Z'), '2026-07-15T22:30:00.000+03:00');
  assert.equal(helsinkiTimestamp('2026-03-29T00:59:59Z'), '2026-03-29T02:59:59.000+02:00');
  assert.equal(helsinkiTimestamp('2026-03-29T01:00:00Z'), '2026-03-29T04:00:00.000+03:00');
  assert.equal(helsinkiTimestamp('2026-01-01T22:00:00'), null);
});

test('flags use exact Helsinki vote start and present ballots', () => {
  const vote = {id:'late',date:'2026-01-15T20:00:00Z',startsAt:'2026-01-15T20:00:00Z',document:'HE 1/2026 vp',
    title:'Testi',yes:49,no:45,abstain:4};
  assert.deepEqual(voteAnomaly(vote), {vote_id:'late',matter_id:'HE 1/2026 vp',title:'Testi',
    timestamp_helsinki:'2026-01-15T22:00:00.000+02:00',present_count:98,jaa:49,ei:45,
    flags:['LATE_NIGHT','LOW_ATTENDANCE','CLOSE_VOTE']});
  assert.equal(voteAnomaly({...vote,startsAt:'2026-01-15T19:59:59Z'}).flags.includes('LATE_NIGHT'),false);
});

test('attendance denominator respects mandates and interruptions', () => {
  const votes = ['early','joined','interrupted','returned'].map((id,i)=>({
    id,date:['2023-04-04T10:00:00+03:00','2023-04-05T10:00:00+03:00',
      '2024-01-01T10:00:00+02:00','2024-06-01T10:00:00+03:00'][i],yes:100,no:40,abstain:0
  }));
  const ballots = votes.map((vote,i)=>[vote.id,'1001','x',i===2?'absent':i===1?'yes':'no']);
  const members = [{id:'1001',stats:{votes:4,yes:2,no:1,abstain:0}}];
  const profiles = {members:{1001:{terms:[{from:'2023-04-05',to:''}],
    interruptions:[{from:'2024-01-01',to:'2024-05-01'}],government:{fi:[]},bodies:{fi:[]}}}};
  const result = buildAttendance({votes,members,ballots},profiles).members[0];
  assert.equal(result.attendance_votes,2);
  assert.equal(result.attendance_pct,100);
});

test('known mandate with no eligible ballots returns null and zero instead of the aggregate', () => {
  const votes = [{id:'before',date:'2023-01-01T10:00:00+02:00',yes:100,no:40,abstain:0}];
  const members = [{id:'1001',stats:{votes:1,yes:1,no:0,abstain:0}}];
  const profiles = {members:{1001:{terms:[{from:'2023-04-05',to:''}],interruptions:[],government:{fi:[]},bodies:{fi:[]}}}};
  const result = buildAttendance({votes,members,ballots:[['before','1001','x','yes']]},profiles).members[0];
  assert.equal(result.attendance_pct,null);
  assert.equal(result.attendance_votes,0);
  assert.equal(participation({attendance:result,stats:{participation:100}}),null);
  assert.equal(participationVotes({attendance:result,stats:{votes:1}}),0);
  assert.equal(participation({stats:{participation:75}}),75);
  assert.equal(participationVotes({stats:{votes:4}}),4);
});
