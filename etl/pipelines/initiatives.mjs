const titleKey = title => title.toLocaleLowerCase('fi').replace(/^kansalaisaloite:\s*/u, '').replace(/[^\p{L}\p{N}]+/gu, '');
const day = (start,end) => {
  const count = (Date.parse(end) - Date.parse(start)) / 86400000;
  return Number.isInteger(count) && count >= 0 ? count : null;
};
const decisions = { 'Hyväksytty': 'APPROVED', 'Hyväksytty muutettuna': 'APPROVED', 'Hylätty': 'REJECTED', 'Rauennut': 'LAPSED' };
const choices = { yes: 'jaa', no: 'ei', abstain: 'tyhjaa', absent: 'poissa' };
function finalVote(parliament, id, date) {
  const ballot = parliament.votes.find(vote => vote.document === id && vote.date.startsWith(date)
    && !vote.isAmendment && /^Kansalaisaloitteen (?:hyväksyminen|hylkääminen) JAA\s*\/\s*(?:hyväksyminen|hylkääminen) EI/iu.test(vote.question));
  if (!ballot) return {};
  const groups = {};
  for (const [voteId,,party,choice] of parliament.ballots) {
    if (voteId !== ballot.id || !choices[choice]) continue;
    const group = groups[party] ||= { jaa: 0, ei: 0, tyhjaa: 0, poissa: 0 };
    group[choices[choice]]++;
  }
  return { vote_id: ballot.id, question: ballot.question, support_choice: /hyväksyminen JAA/iu.test(ballot.question) ? 'jaa' : 'ei',
    party_vote_breakdown: groups };
}

// Daily API totals can omit signatures collected outside the service.
// Each report explicitly identifies the day the threshold was reached.
const reportedThresholds = new Map([
  ['14459', { start:'2024-12-06', reached:'2024-12-09', url:'https://yle.fi/a/74-20130117' }],
  ['14659', { start:'2025-01-01', reached:'2025-02-25', url:'https://yle.fi/a/74-20145979' }]
]);
export function buildInitiatives(initiatives, matters, parliament, asOf) {
  const rows = initiatives.map(i => {
    const report = !i.reached && i.count >= 50000 && reportedThresholds.get(String(i.id));
    const fallback = report && report.start === i.start && report.reached <= asOf;
    const reached = fallback ? report.reached : i.reached;
    return {
      initiative_id: i.id, title: i.title, launched_date: i.start, support_count: i.count,
      days_to_50k: day(i.start, reached), reached, ...(fallback && { threshold_url: report.url }),
      kansalaisaloite_url: 'https://www.kansalaisaloite.fi/fi/aloite/' + i.id
    };
  });
  const unmatched = [];
  for (const matter of matters) {
    const id = matter.eduskuntatunnus.fi;
    const dates = code => matter.kasittelyt.fi.filter(r => r.yleinenkasittelyvaihetunnus === code).map(r => r.tapahtumapvm).sort();
    const sent = dates('JATTO')[0] || matter.laadintapvm.fi;
    // Parliament adds "on" to the title of the 2024 strike initiative.
    const candidates = rows.filter(row => row.launched_date <= sent && !row.kaa_id &&
      (id === 'KAA 3/2024 vp' && row.initiative_id === '13148' || titleKey(row.title) === titleKey(matter.nimeke.fi)));
    if (candidates.length !== 1) { unmatched.push(id); continue; }
    const entered = dates('ILMVK')[0], report = dates('VKPM').at(-1);
    const end = matter.paattymispvm?.fi;
    const outcome = decisions[matter.kokonaispaatosnimi?.fi] || (end ? 'OTHER' : 'IN_PROGRESS');
    Object.assign(candidates[0], { kaa_id: id, sent_to_parliament_date: sent, decided_date: end,
      committee_start: entered, committee_report: report, days_in_committee: day(entered, report || end || asOf),
      total_parliament_days: day(sent, end || asOf), outcome,
      ...(end && finalVote(parliament, id, end)) });
  }
  return { rows, unmatched };
}
