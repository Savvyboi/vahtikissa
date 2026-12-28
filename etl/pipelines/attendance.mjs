import { normalizeMatterId, normalizeMpId } from '../lib/normalize.mjs';
import { helsinkiDay } from '../../app-utils.js';

const clock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Helsinki', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  fractionalSecondDigits: 3, timeZoneName: 'longOffset'
});

export function helsinkiTimestamp(value) {
  // Never interpret an unzoned value in the build machine's local time zone.
  if (!/T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:?\d{2})$/iu.test(value || '')) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const parts = Object.fromEntries(clock.formatToParts(date).map(({ type, value }) => [type, value]));
  const { year, month, day, hour, minute, second, fractionalSecond, timeZoneName } = parts;
  return `${year}-${month}-${day}T${hour}:${minute}:${second}.${fractionalSecond}${timeZoneName.slice(-6)}`;
}

export function voteAnomaly(vote) {
  const timestamp = helsinkiTimestamp(vote.startsAt) || helsinkiTimestamp(vote.date);
  const hour = timestamp ? Number(timestamp.slice(11, 13)) : null;
  const { yes, no, abstain } = vote;
  if (![yes, no, abstain].every(n => Number.isInteger(n) && n >= 0)) {
    throw new Error('Invalid vote tally for ' + vote.id);
  }
  const present = yes + no + abstain;
  const flags = [];
  if (hour !== null && (hour >= 22 || hour < 6)) flags.push('LATE_NIGHT');
  if (present < 100) flags.push('LOW_ATTENDANCE');
  if (Math.abs(yes - no) <= 10) flags.push('CLOSE_VOTE');
  return {
    vote_id: vote.id, matter_id: normalizeMatterId(vote.document) || vote.document || null,
    title: vote.title, timestamp_helsinki: timestamp, present_count: present, jaa: yes, ei: no, flags
  };
}

export function buildAttendance({ votes, members, ballots = [] }, profiles) {
  const records = votes.map(voteAnomaly);
  const voteDates = new Map(votes.map(vote => [String(vote.id), helsinkiDay(vote.date)]));
  const ballotsByMember = new Map();
  // Parliament's lifetime member aggregate can include roll calls from before
  // an MP's mandate. Calculate the attendance denominator over their mandate.
  for (const ballot of ballots) {
    const [voteId, memberId, , choice] = Array.isArray(ballot)
      ? ballot : [ballot.voteId, ballot.mpId, ballot.party, ballot.choice];
    const day = voteDates.get(String(voteId));
    if (!day || !['yes', 'no', 'abstain', 'absent'].includes(choice)) continue;
    if (!ballotsByMember.has(String(memberId))) ballotsByMember.set(String(memberId), []);
    ballotsByMember.get(String(memberId)).push({ day, choice });
  }
  const days = [...new Set(records.map(record => record.timestamp_helsinki?.slice(0, 10)).filter(Boolean))].sort();
  // Use last vote day for filters and count overlapping days for historical context.
  const heldOn = (role, day) => role.from && role.from <= day && (!role.to || role.to >= day);
  const attendance = members.map(({ id, stats }) => {
    const mp_id = normalizeMpId(id);
    const profile = profiles.members[mp_id];
    const ministers = profile?.government?.fi;
    const speakers = profile?.bodies?.fi?.filter(item => /^puhemies$/iu.test(item.role));
    const terms = profile?.terms || [];
    const interruptions = profile?.interruptions || [];
    const servedOn = day => terms.some(term => term.from && term.from <= day && (!term.to || term.to >= day))
      && !interruptions.some(term => term.from && term.from <= day && (!term.to || term.to >= day));
    const termBallots = ballotsByMember.get(String(id))?.filter(ballot => servedOn(ballot.day)) || [];
    const hasMandateData = terms.length > 0 && ballotsByMember.has(String(id));
    const attendancePct = hasMandateData
      ? termBallots.length ? Math.round(100 * termBallots.filter(ballot => ballot.choice !== 'absent').length / termBallots.length) : null
      : stats.votes ? Math.round(100 * (stats.yes + stats.no + stats.abstain) / stats.votes) : null;
    return {
      mp_id,
      attendance_pct: attendancePct,
      attendance_votes: hasMandateData ? termBallots.length : stats.votes || 0,
      is_minister: ministers?.some(role => heldOn(role, days.at(-1))) ?? null,
      is_speaker: speakers?.some(role => heldOn(role, days.at(-1))) ?? null,
      minister_days: ministers ? days.filter(day => ministers.some(role => heldOn(role, day))).length : null,
      speaker_days: speakers ? days.filter(day => speakers.some(role => heldOn(role, day))).length : null
    };
  });
  return { votes: records.filter(record => record.flags.length), members: attendance };
}
