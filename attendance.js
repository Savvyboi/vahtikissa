import { escapeHTML as e } from './app-utils.js';

export function voteFlagLabel(flag, ui) {
  switch (flag) {
    case 'LATE_NIGHT': return ui('Yöäänestys', 'Nattomröstning', 'Late-night vote');
    case 'LOW_ATTENDANCE': return ui('Matala osallistuminen (<100)', 'Lågt deltagande (<100)', 'Low attendance (<100)');
    case 'CLOSE_VOTE': return ui('Tiukka äänestys', 'Jämn omröstning', 'Close vote');
    case 'NO_VOTES': return ui('Ei kirjattuja ääniä', 'Inga registrerade röster', 'No votes recorded');
    default: return '';
  }
}

export function voteFlags(vote) {
  // A 0–0 record (e.g. a secret ballot) is not evidence of a close contest.
  if (vote.anomaly?.present_count === 0) return ['NO_VOTES'];
  return vote.anomaly?.flags || [];
}

export function voteBadges(vote, ui) {
  const flags = voteFlags(vote);
  if (!flags.length) return '';
  const badges = flags.map(flag => {
    let detail = '';
    if (flag === 'LATE_NIGHT') detail = vote.anomaly.timestamp_helsinki.slice(11, 16);
    if (flag === 'LOW_ATTENDANCE') detail = String(vote.anomaly.present_count);
    if (flag === 'CLOSE_VOTE') detail = ui('ero', 'skillnad', 'margin') + ' ' + Math.abs(vote.yes - vote.no);
    return `<span class="pill">${e(voteFlagLabel(flag, ui))}${detail ? ' · ' + e(detail) : ''}</span>`;
  });
  return `<span class="vote-flags">${badges.join(' ')}</span>`;
}

export function attendanceContext(member, ui, detailed = false) {
  const role = member.attendance;
  if (!role) return '';
  const labels = [];
  if (role.is_speaker || role.speaker_days) {
    labels.push([ui('Puhemiehenä', 'Talman', 'Speaker'), role.speaker_days]);
  }
  if (role.is_minister || role.minister_days) {
    labels.push([ui('Ministerinä', 'Minister', 'Minister'), role.minister_days]);
  }
  if (!labels.length) return '';
  const badge = labels.map(([label, count]) => {
    const unit = count === 1 ? ui('äänestyspäivä', 'omröstningsdag', 'voting day')
      : ui('äänestyspäivää', 'omröstningsdagar', 'voting days');
    return `<span class="pill">${label} · ${e(count)} ${unit}</span>`;
  }).join(' ');
  if (!detailed) return `<span class="attendance-role">${badge}</span>`;
  const notes = [];
  if (role.speaker_days) notes.push(ui('Puhemies ei äänestä. Osuus lasketaan vain kirjatuista äänimerkinnöistä.',
    'Talmannen röstar inte. Andelen bygger endast på registrerade röster.', 'The Speaker does not vote. Only recorded ballots enter the percentage.'));
  if (role.minister_days) notes.push(ui('Hallitustyö ja EU-kokoukset voivat vaikuttaa ministerin osallistumiseen.',
    'Regeringsarbete och EU-möten kan påverka en ministers deltagande.', 'Government duties and EU meetings may affect a minister’s attendance.'));
  return `<div class="attendance-note">${badge}<p>${notes.join(' ')}</p></div>`;
}

// Keep the full directory searchable. Narrow only an attendance comparison.
export function attendanceComparison(before, state, ui, redraw) {
  const label = document.createElement('label');
  label.className = 'attendance-filter';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = !!state.includeOfficers;
  input.onchange = () => { state.includeOfficers = input.checked; redraw(); };
  label.append(input, ui('Näytä myös viimeisimmän äänestyspäivän ministerit ja puhemies',
    'Visa även ministrarna och talmannen den senaste omröstningsdagen',
    'Include ministers and the Speaker on the latest voting day'));
  before.before(label);
  return members => {
    label.hidden = state.sort !== 'participation' && state.min === '' && state.max === '';
    return label.hidden || input.checked ? members : members.filter(({ attendance }) =>
      !attendance?.is_minister && !attendance?.is_speaker);
  };
}

export function participation(member) {
  return member.attendance ? member.attendance.attendance_pct : member.stats?.participation;
}

export function participationVotes(member) {
  return member.attendance ? member.attendance.attendance_votes : member.stats?.votes;
}
