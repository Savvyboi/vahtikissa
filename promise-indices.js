const binary = choice => choice === 'yes' || choice === 'no';

export function expectedVote(answer, agreeVote) {
  if (!Number.isInteger(answer) || answer < 1 || answer > 5 || answer === 3 || !binary(agreeVote)) return null;
  if (answer > 3) return agreeVote;
  return agreeVote === 'yes' ? 'no' : 'yes';
}

export function reviewedVoteIds(evidence) {
  return [...new Set([
    ...evidence.comparisons.map(item => item.voteId),
    ...evidence.consistencyPairs.flatMap(pair => pair.votes.map(item => item.voteId))
  ])];
}

export function indexResult(rows) {
  const compared = rows.filter(row => typeof row.match === 'boolean');
  const matching = compared.filter(row => row.match).length;
  return { matching, compared: compared.length, score: compared.length ? matching / compared.length : null };
}

export function buildPromiseIndices(evidence, answers, data, ballotsByVote) {
  const votes = new Map(data.votes.map(vote => [vote.id, vote]));
  const candidates = new Map(answers.entries.map(candidate => [String(candidate.mpId), candidate]));
  const questions = new Map(answers.questions.map(question => [question.id, question]));
  const voteChoices = new Map([...ballotsByVote].map(([id, ballots]) => {
    const groups = Map.groupBy(ballots.filter(ballot => ballot.voteId === id), ballot => String(ballot.mpId));
    return [id, new Map([...groups].filter(([, rows]) => rows.length === 1).map(([mpId, [row]]) => [mpId, row.choice]))];
  }));
  const readVote = (item, mpId) => {
    const vote = votes.get(item.voteId);
    if (vote?.document !== item.document) return { vote: null, actual: null, available: false };
    const choices = voteChoices.get(item.voteId);
    return { vote, actual: choices?.get(mpId) ?? null, available: Boolean(choices) };
  };
  return data.members.map(member => {
    const mpId = String(member.id);
    const candidate = candidates.get(mpId);
    const comparisons = evidence.comparisons.map(item => {
      const { vote, actual, available } = readVote(item, mpId);
      const question = questions.get(item.questionId);
      const answer = question ? candidate?.answers?.[item.questionId] ?? null : null;
      const expected = expectedVote(answer, item.agreeVote);
      const match = expected && binary(actual) ? actual === expected : null;
      return { item, question, answer, expected, actual, available, vote, match };
    });
    const pairs = evidence.consistencyPairs.map(pair => {
      const decisions = pair.votes.map(item => ({ item, ...readVote(item, mpId) }));
      const complete = decisions.every(decision => binary(decision.actual) && binary(decision.item.supportVote));
      const supports = decisions.map(decision => decision.actual === decision.item.supportVote);
      return { pair, decisions, match: complete ? supports.every(support => support === supports[0]) : null };
    });
    return { member, candidate, comparisons, pairs, promise: indexResult(comparisons), consistency: indexResult(pairs) };
  });
}
