import { businessId, financeOrganisationId, organisationKey } from '../../campaign-finance-data.js';
import { normalizeBusinessId } from '../lib/normalize.mjs';
import { pdf } from './pevl.mjs';

const namePattern = /^(?:(.*?) )?((?:\p{Lu}[\p{L}.-]+ ){1,2}(?:af |von |de )?\p{Lu}[\p{L}.-]+)$/u;
const orgMarker = /ministeriö|yliopisto|virasto|keskus|liitto|laitos|kaupunki|yhdistys|hallitus|valtuutettu|korkeakoulu|pankki|(?:^|\s)(?:ry|rf|oyj?|sr|ab)\b/iu;

export function parseExpert(title) {
  const match = /(?:^|\s)([A-Za-zÅÄÖåäö]+[VJ])\s+\d{1,2}\.\d{1,2}\.\d{4}\s*(.*)$/u.exec(title);
  if (!match) return null;
  const [, panel, description] = match;
  const name = description.replace(/\s*Asiantuntijalausunto\s*$/iu, '').trim();
  // Titles and degrees can themselves contain commas. Check only the name
  // for organization markers so e.g. hallitusneuvos remains a job title.
  const parts = name.replace(/\s+/gu, ' ').split(/\s*,\s*/u);
  let person = '', organization = name;
  for (const [i, part] of parts.entries()) {
    const match = namePattern.exec(part);
    if (!match || orgMarker.test(match[2])) continue;
    if (!match[1] || !/[\p{Ll})]$/u.test(match[1])) continue;
    person = match[2];
    organization = parts.slice(i + 1).join(', ');
    break;
  }
  organization = organization.replace(/^[,\s]+|[,\s]+$/gu, '');
  return { committee_code: panel === 'SuVtJ' ? 'SuV' : panel.endsWith('J') ? 'VaV' : panel,
    ...(panel.endsWith('J') && { subcommittee: panel }), organization, ...(person && { expert_name: person }), label: name };
}

export function expertCategory(org, label) {
  if (/^(luonnonvarakeskus|suomen ympäristökeskus|suomen ilmastopaneeli|ulkopoliittinen instituutti|sitra)(?:\s|$)/iu.test(org)) return 'research';
  if (/^(eduskunnan oikeusasiamiehen kanslia|tulli|huoltovarmuuskeskus)(?:\s|$)/iu.test(org)) return 'public';
  if (/^hus-yhtymä(?:\s|$)/iu.test(org)) return 'municipal';
  if (/^(wwf suomi|suomen asianajajat)(?:\s|$)/iu.test(org)) return 'ngo';
  if (/yliopisto|korkeakoulu|universitet|tutkimuslaitos|tutkimuskeskus|terveyden ja hyvinvoinnin laitos|professori|tutkija/iu.test(org || label)) return 'research';
  if (/ministeriö|virasto|hallitus|valtioneuvoston|eduskunta|oikeusasiamies|tuomioistuin|oikeus$|laitos$|poliisi|puolustusvoimat|valtuutetu|suomen pankki|verohallinto|finanssivalvonta|^kela$|kansaneläkelaitos/iu.test(org)) return 'public';
  if (/kaupunki|kunta$|hyvinvointialue|kuntayhtymä/iu.test(org)) return 'municipal';
  if (/ammatti(liitto|järjestö)|ammattiliitto|työntekij|palkansaaj|^akava|^tehy|^suomen lähi-|^julkisten ja hyvinvointialojen|^opetusalan ammatti|^STTK\b|^SAK\b/iu.test(org)) return 'union';
  if (/elinkeino|teollisuus|yrittäj|työnantaj|kauppakamari|kaupan liitto|finanssiala|yritykset|^MTK\b|\b(?:oyj?|abp?)$/iu.test(org)) return 'business';
  if (/\b(?:ry|rf|sr)\b|säätiö|yhdistys|järjestö|liitto/iu.test(org)) return 'ngo';
  return org ? 'unknown' : 'individual';
}

// A matching name is a search lead. Only source IDs establish a verified link.
export function registryNames(lobbying) {
  const names = new Map();
  for (const row of lobbying) {
    const id = businessId(normalizeBusinessId(row.companyId));
    if (!id) continue;
    for (const alias of (row.actor || '').split(';')) {
      const key = organisationKey(alias);
      if (!key) continue;
      if (!names.has(key)) names.set(key, id);
      else if (names.get(key) !== id) names.set(key, null);
    }
  }
  return names;
}

export function matchRegistryName(row, names) {
  delete row.registryNameId;
  row.organization = row.organization?.replace(/^[,\s]+|[,\s]+$/gu, '');
  if (row.y_tunnus || !row.organization || row.category === 'individual') return;
  const id = names.get(organisationKey(row.organization));
  if (id) row.registryNameId = id;
}

export function buildExperts(documents, lobbying) {
  const names = registryNames(lobbying);
  const registeredIds = new Set(lobbying.map(row => businessId(normalizeBusinessId(row.companyId))).filter(Boolean));
  const years = {}, excluded = { noPdf: 0, noCommittee: 0 };
  const seen = new Set();
  for (const doc of documents) {
    if (!doc.liiteSaatavilla) { excluded.noPdf++; continue; }
    const expert = parseExpert(doc.nimeketeksti);
    if (!expert) { excluded.noCommittee++; continue; }
    if (seen.has(doc.edktunnus)) throw new Error('Duplicate expert statement');
    seen.add(doc.edktunnus);
    const id = businessId(normalizeBusinessId(doc.y_tunnus));
    const year = doc.laadintapvm.slice(0, 4);
    (years[year] ||= []).push({ ...expert, matter_id: doc.vireilletuloEduskuntatunnus, date: doc.laadintapvm,
      category: expertCategory(expert.organization, expert.label), is_registered_lobbyist: registeredIds.has(id),
      ...(registeredIds.has(id) && { y_tunnus: id, identity: 'business-id' }), statement_url: pdf(doc.edktunnus) });
  }
  for (const rows of Object.values(years)) for (const row of rows) matchRegistryName(row, names);
  return { years, overview: summarizeExperts(years, excluded) };
}

export function summarizeExperts(years, excluded) {
  const byMatter = {}, byCommittee = {};
  function count(group,row) {
    group.total++;
    if (row.y_tunnus) group.registered++;
    if (row.registryNameId) group.nameMatches++;
    if (!row.organization || !row.label) return;
    const name = row.y_tunnus || organisationKey(row.organization);
    if (!name) return;
    if (!group.organizations.has(name)) group.organizations.set(name, {
      name: row.organization, count: 0, category: row.category, id: row.y_tunnus, registryNameId: row.registryNameId, example: row.statement_url
    });
    group.organizations.get(name).count++;
  }
  const empty = () => ({ total: 0, registered: 0, nameMatches: 0, organizations: new Map() });
  for (const [year, rows] of Object.entries(years)) {
    for (const row of rows) {
      const matter = byMatter[row.matter_id] ||= { years: [], ...empty() };
      if (!matter.years.includes(year)) matter.years.push(year);
      count(matter,row);
      count(byCommittee[row.committee_code] ||= empty(),row);
    }
  }
  for (const group of [...Object.values(byCommittee), ...Object.values(byMatter)]) {
    group.registered_lobbyist_share_pct = 100 * group.registered / group.total;
    group.organizations = [...group.organizations.values()].sort((a,b) => b.count-a.count || a.name.localeCompare(b.name, 'fi'));
    if (group.years) {
      group.count = group.total;
      group.top_invited_orgs = group.organizations.slice(0,5).map(({name,id,count}) => ({name,id,count}));
      delete group.organizations;
    }
  }
  return { excluded, byMatter, byCommittee };
}

// Use the MP's actual committee term on the statement date. A committee
// assignment cannot establish whether the member attended a particular session.
export function linkDonorStatements(contributions, candidates, profiles, rows) {
  const byId = Map.groupBy(rows.filter(row => row.identity === 'business-id' && row.y_tunnus), row => row.y_tunnus);
  const members = new Map(candidates.map(c => [c.key, profiles[c.mpId]]));
  return contributions.map(({ hearing: old, ...row }) => {
    const seats = members.get(row.candidateKey)?.committees || [];
    const match = byId.get(financeOrganisationId(row))?.find(s => seats.some(seat =>
      seat.id === s.committee_code.toUpperCase() + '01' && seat.from <= s.date && (!seat.to || s.date < seat.to)));
    return match ? { ...row, hearing: { committee: match.committee_code, date: match.date, url: match.statement_url } } : row;
  });
}
