export function shuffled(options, random = Math.random) {
  const result = [...options];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export const hasVote = answer => [-1, 0, 1].includes(answer?.choice);
export const minimum = 3;

export function agreement(answer, position) {
  if (!hasVote(answer) || position == null) return null;
  return 1 - Math.abs(answer.choice - position) / 2;
}

export function groupPosition({ yes, no, abstain }) {
  const cast = yes + no + abstain;
  return cast ? (yes - no) / cast : null;
}

function score(rows, answers) {
  return Array.from(rows.values(), row => {
    let compared = 0, weight = 0, sum = 0;
    for (const [id, entry] of Object.entries(row.votes)) {
      const match = agreement(answers[id], entry.position);
      if (match == null) continue;
      compared++;
      weight += answers[id].weight;
      sum += answers[id].weight * match;
    }
    // Keep the unrounded score for sorting and deciding ties.
    return { ...row, compared, pct: compared >= minimum ? 100 * sum / weight : null };
  }).sort((a, b) => (b.pct ?? -1) - (a.pct ?? -1) || b.compared - a.compared || a.name.localeCompare(b.name, 'fi'));
}

export function compareVotes(records, answers) {
  const groups = new Map(), members = new Map();
  for (const { id, entries } of records) {
    for (const ballot of entries) {
      const { party, choice, name } = ballot;
      if (!groups.has(party)) groups.set(party, { id: party, name: party.toUpperCase(), votes: {} });
      const tally = groups.get(party).votes[id] ??= { yes: 0, no: 0, abstain: 0, absent: 0 };
      tally[choice]++;
      if (!members.has(ballot.id)) members.set(ballot.id, { id: ballot.id, name, votes: {} });
      const position = { yes: 1, no: -1, abstain: 0, absent: null }[choice];
      members.get(ballot.id).votes[id] = { party, choice, position };
    }
    for (const group of groups.values()) {
      const vote = group.votes[id];
      if (vote) vote.position = groupPosition(vote);
    }
  }
  return { groups: score(groups, answers), members: score(members, answers) };
}

export function policyShares(items, answers, authors) {
  const weights = {};
  let total = 0, none = 0, skipped = 0;
  for (const { id, options } of items) {
    const answer = answers[id];
    if (!answer || answer.choice === 'skip') { skipped++; continue; }
    if (answer.choice === 'none_of_these') { none++; continue; }
    if (!options.some(option => option.id === answer.choice)) throw new Error('Unrelated proposal');
    const { party } = authors[answer.choice];
    weights[party] = (weights[party] ?? 0) + answer.weight;
    total += answer.weight;
  }
  return { weights, total, none, skipped };
}
