import { businessId, financePartyCode, normalized } from '../campaign-finance-data.js';
import { createMpResolver, normalizeBusinessId } from '../etl/lib/normalize.mjs';

const groupParties = new Map([
  ['kokoomuksen eduskuntaryhmä', 'kok'], ['perussuomalaisten eduskuntaryhmä', 'ps'],
  ['sosialidemokraattinen eduskuntaryhmä', 'sdp'], ['keskustan eduskuntaryhmä', 'kesk'],
  ['vihreä eduskuntaryhmä', 'vihr'], ['vasemmistoliiton eduskuntaryhmä', 'vas'],
  ['ruotsalainen eduskuntaryhmä', 'rkp'], ['kristillisdemokraattinen eduskuntaryhmä', 'kd'],
  ['liike nyt -eduskuntaryhmä', 'liike']
]);

export const validBusinessId = value => businessId(normalizeBusinessId(value));

export function donorType(category, organisation, person) {
  if (person || category === '2.3') return 'individual';
  if (category === '2.4') return 'company';
  if (category === '2.5' || category === '2.6') return 'party';
  const name = normalized(organisation).replaceAll('.', '');
  if (/(?:^|\s)(?:säätiö|stiftelse|sr)$/u.test(name)) return 'foundation';
  if (/(?:^|\s)(?:ry|rf)$/u.test(name)) return 'association';
  if (/(?:^|\s)(?:oyj?|abp?|ky|ay|osk|tmi|osuuskunta)$/u.test(name)) return 'company';
  return 'other';
}

export function electionParties(parliament) {
  const voteDates = new Map((parliament.votes || []).filter(vote => vote.date?.startsWith('2023-'))
    .map(vote => [vote.id, vote.date]));
  const earliest = new Map();
  for (const [voteId, mpId, party] of parliament.ballots || []) {
    const date = voteDates.get(voteId);
    if (date && party && (!earliest.has(mpId) || date < earliest.get(mpId).date)) {
      earliest.set(mpId, { party, date });
    }
  }
  return new Map([...earliest].map(([id, value]) => [String(id), value.party]));
}

export function addLobbyingEvidence(contributions, candidates, members, influence) {
  const resolveMp = createMpResolver(members);
  const targetIndex = new Map();
  for (const target of influence.targets) {
    if (target.fi?.organization !== 'Eduskunta' && target.sv?.organization !== 'Riksdagen') continue;
    const name = target.fi?.name || target.sv?.name;
    const mpId = target.kind === 'mp' ? resolveMp(name) : null;
    const party = !name ? groupParties.get(normalized(target.fi?.department)) : null;
    if (mpId || party) targetIndex.set(String(target.id), { mpId, party });
  }
  const byId = new Map();
  const nameIds = new Map();
  for (const item of influence.lobbying) {
    const id = validBusinessId(item.companyId);
    const name = normalized(item.actor);
    if (!id || !name) continue;
    if (!byId.has(id)) byId.set(id, { actor: item.actor, topics: [] });
    if (!nameIds.has(name)) nameIds.set(name, new Set());
    nameIds.get(name).add(id);
    if (item.activityType === 'direct') byId.get(id).topics.push(item);
  }
  const byCandidate = new Map(candidates.map(candidate => [candidate.key, candidate]));
  return contributions.map(({ lobbying: previous, ...row }) => {
    if (row.donorType === 'individual') return row;
    const exactName = nameIds.get(normalized(row.name));
    const orgId = validBusinessId(row.id) || (
      ['company', 'association', 'party', 'foundation'].includes(row.donorType) && exactName?.size === 1
        ? [...exactName][0] : null
    );
    const organization = byId.get(orgId);
    if (!organization) return row;
    const candidate = byCandidate.get(row.candidateKey);
    const campaignParty = financePartyCode(normalized(candidate?.party));
    const evidence = { mp: [], party: [] };
    for (const topic of organization.topics) {
      const targets = (topic.targetIds || []).map(id => targetIndex.get(String(id))).filter(Boolean);
      if (candidate?.mpId && targets.some(target => target.mpId === candidate.mpId)) evidence.mp.push(topic);
      if (campaignParty && targets.some(target => target.party === campaignParty)) evidence.party.push(topic);
    }
    const contacts = Object.entries(evidence).flatMap(([target, topics]) => topics
      .sort((a, b) => (b.reported || '').localeCompare(a.reported || '') || String(a.id).localeCompare(String(b.id)))
      .slice(0, 3).map(({ id, diaryNumber }) => ({ id, diaryNumber, target })));
    const contactCount = new Set([...evidence.mp, ...evidence.party].map(topic => topic.id)).size;
    return { ...row, lobbying: { orgId, actor: organization.actor, registered: true, contactCount, contacts } };
  });
}
