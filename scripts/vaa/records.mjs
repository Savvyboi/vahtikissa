import { quizContent, quizVoteIds } from '../../vote-match-questions.js';

// Return only the reviewed divisions. Never substitute an MP's current group.
export function previewRecords({ votes, ballots, members, metadata }) {
  const { questions } = quizContent(votes, 'fi');
  if (!metadata?.editorial && questions.length !== quizVoteIds.length) throw new Error('Missing division or bill mismatch');
  for (const q of questions) {
    if (q.isAmendment || !/hyväksyminen|yleissopimuksen irtisanominen/iu.test(q.question)
      || !q.resultUrl?.endsWith('/' + q.id)) throw new Error('Unexpected vote type or source in ' + q.id);
  }
  const names = new Map(members.map(m => [m.id, [m.firstName, m.lastName].join(' ')]));
  const rows = new Map(questions.map(q => [q.id, new Map()]));
  for (const [vote, id, party, choice] of ballots) {
    const row = rows.get(vote);
    if (!row) continue;
    if (row.has(id) || !names.has(id) || !party || !['yes','no','abstain','absent'].includes(choice)) {
      throw new Error('Invalid ballot in ' + vote);
    }
    row.set(id, { id, party, choice, name: names.get(id) });
  }
  return questions.map(({ id, document, date, documentUrl, minutesUrl, resultUrl, last_fetched_at, yes, no, abstain, absent }) => {
    const entries = Array.from(rows.get(id).values());
    const totals = { yes, no, abstain, absent };
    for (const [choice, count] of Object.entries(totals)) {
      const shown = entries.filter(row => row.choice === choice).length;
      if (shown !== count && (!metadata?.editorial || shown > count)) throw new Error('Tally mismatch in ' + id);
    }
    return { id, document, date, documentUrl, minutesUrl, resultUrl, last_fetched_at: last_fetched_at || metadata?.last_fetched_at, totals, entries };
  });
}
