export const choices = ['favor', 'against', 'abstention', 'unrecorded'];

export function inOffice(member, date) {
  return member.startDate <= date && (!member.endDate || date <= member.endDate);
}

export function distribution(items, choice) {
  const counts = { favor: 0, against: 0, abstention: 0, unrecorded: 0 };
  for (const item of items) counts[choice(item) || 'unrecorded']++;
  return choices.map(key => counts[key]);
}

export function memberStats(member, data) {
  const votes = data.votes.filter(vote => inOffice(member, vote.date));
  const counts = distribution(votes, vote => vote.ballots[member.id]);
  const speeches = data.speeches.filter(speech => speech.member === member.id);
  return { votes, counts, speeches, recorded: votes.length - counts[3] };
}

export function mepDirectory(data) {
  const members = data.members.map(member => {
    const { votes, recorded, speeches } = memberStats(member, data);
    return { ...member, recordedVotes: recorded, rollCalls: votes.length, speechCount: speeches.length };
  });
  return { members, updated: data.updated, voteCount: data.votes.length, speechCount: data.speeches.length };
}

export function voteStats(vote, members) {
  const eligible = members.filter(member => inOffice(member, vote.date));
  return { eligible, counts: distribution(eligible, member => vote.ballots[member.id]) };
}

export function sourceText(labels, lang) {
  return labels?.[lang]?.trim() || '';
}

export function documentURL(id, lang) {
  return 'https://data.europarl.europa.eu/distribution/doc/' + id + '_' + lang + '.pdf';
}

export function officialRecords(data, lang, briefs = {}) {
  const subjects = {};
  const votes = data.votes.filter(v => sourceText(data.subjects[v.subject], lang) && sourceText(v.label, lang))
    .map(v => {
      subjects[v.subject] = { [lang]: sourceText(data.subjects[v.subject], lang) };
      return { ...v, label: { [lang]: sourceText(v.label, lang) } };
    });
  const speeches = data.speeches.filter(s => s.language === lang && s.text?.trim() && sourceText(s.title, lang))
    .map(s => ({ ...s, title: { [lang]: sourceText(s.title, lang) } }));
  const legislation = (data.legislation || []).filter(law => law.versions[lang]?.title && law.versions[lang]?.description
    && law.versions[lang]?.issued).map(law => {
    const { id, date, procedure } = law;
    const { title, description } = law.versions[lang];
    const cached = briefs[id];
    const overview = cached && cached.issued === law.versions.en?.issued && cached.brief?.[lang];
    const references = new Set(law.references);
    const related = votes.filter(v => v.date === date && (references.has(v.label[lang].match(/\b[ABC]10-\d{4}\/\d{4}\b/u)?.[0])
      || subjects[v.subject][lang].replace(/\s+\*+[IV]*$/u, '') === title));
    return { id, date, procedure, title, description, voteIds: related.map(v => v.id),
      ...(overview ? { overview, model: cached.model, ai_generated: true,
        human_reviewed: cached.human_reviewed === true, reviewer: cached.reviewer ?? null,
        reviewed_at: cached.reviewed_at ?? null, review_key: cached.review_key } : {}) };
  });
  return { updated: data.updated, lang, members: data.members, subjects, votes, speeches, legislation };
}

export function matchesRecord(row, terms, { q, year, choice, speaker }, member) {
  return (!year || row.date.startsWith(year))
    && (!speaker || speaker === row.member)
    && (!choice || (row.ballots[member.id] || 'unrecorded') === choice)
    && (!q || terms.some(value => value?.toLocaleLowerCase('fi').includes(q.trim().toLocaleLowerCase('fi'))));
}
