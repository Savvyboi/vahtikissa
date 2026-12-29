export const VTV = 'https://www.vaalirahoitusvalvonta.fi';
export const financeBase = '#/elections/funding';
export const partyFinanceBase = '#/rahoitus';
export const partyFinanceYears = [2026, 2025];
export const financeTitle = lang => ({ en: 'Campaign finance', sv: 'Valfinansiering' }[lang] || 'Vaalirahoitus');
export const financeEntry = lang => `<a class="finance-entry" href="${financeBase}">${financeTitle(lang)} →</a>`;
export const candidateDatasets = VTV + '/fi/index/vaalirahoitus/haetietoavaalirahoitusilmoituksista/tutkitietoaineistoja.html';
export const partyDatasets = VTV + '/en/frontpage/politicalpartyfunding/searchpoliticalpartyfundingdisclosures/Exploredatasets.html';
export const partyReports = VTV + '/en/frontpage/politicalpartyfunding/searchpoliticalpartyfundingdisclosures/fundingandcontributions.html';
export const trackerGuidance = VTV + '/fi/index/ajankohtaista/eduskuntavaalit2027-namaehdokkaanonmuistettavavaalirahoituksesta.html';
export const elections2027 = { advanceStart: '2027-03-18', advanceEnd: '2027-04-17', finalDeadline: '2027-06-21', limitedFrom: '2027-05-21', expiresFrom: '2032-04-21' };
export const expires2023 = '2028-04-05';

export const partyBusinessIds = {
  sdp: '0117005-2', ps: '1044184-6', kok: '0213498-5', kesk: '0201471-3', vihr: '0771677-3',
  vas: '0802437-3', rkp: '0215325-4', kd: '0215283-3', liike: '2943623-8'
};
export const financePartyCode = code => ({ sd: 'sdp', r: 'rkp', liik: 'liike' }[code] || code);

const finnishDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Helsinki', dateStyle: 'short' });
export const helsinkiDate = (date = new Date()) => finnishDate.format(date);
export const cleanText = value => String(value ?? '').normalize('NFC').trim().replace(/\s+/gu, ' ');
export const normalized = value => cleanText(value).toLocaleLowerCase('fi');

// Keep Finnish letters distinct and ignore only punctuation and legal forms.
export function organisationKey(value) {
  return normalized(value).replace(/[.,]/gu, ' ').replace(/\s+/gu, ' ').trim()
    .replace(/(?:\s+(?:ry|rf|sr|oyj?|abp?))+$/u, '').trim();
}

export function memberCampaign(candidates, member) {
  return member?.id ? candidates.find(row => String(row.mpId) === String(member.id)) || null : null;
}

export function businessId(value) {
  const code = cleanText(value);
  if (!/^\d{7}-\d$/u.test(code)) return '';
  const remainder = [7, 9, 10, 5, 8, 4, 2].reduce((sum, weight, index) => sum + weight * Number(code[index]), 0) % 11;
  return remainder !== 1 && Number(code[8]) === (remainder === 0 ? 0 : 11 - remainder) ? code : '';
}

export const financeOrganisationId = donor => businessId(donor?.id) || businessId(donor?.lobbying?.orgId);
export const financeOrganisationHref = id => `${financeBase}/organisations?org=${encodeURIComponent(id)}`;

export function campaignRows(snapshot, today = helsinkiDate()) {
  return today < expires2023 ? (snapshot?.candidates || []) : [];
}

export function campaignContributions(snapshot, today = helsinkiDate()) {
  if (today >= expires2023) return [];
  const rows = snapshot?.contributions?.length ? snapshot.contributions : snapshot?.donations;
  return rows?.length ? rows : snapshot?.candidates?.length ? null : [];
}

function sumReported(sources, keys) {
  const amounts = keys.map(key => sources[key]).filter(Number.isFinite);
  return amounts.length ? amounts.reduce((sum, amount) => sum + amount, 0) : null;
}

export function campaignFundingMix(record) {
  const sources = record?.fundingSources || {};
  const groups = [
    { key: 'own', amount: sumReported(sources, ['own']) },
    { key: 'party', amount: sumReported(sources, ['party', 'partyAssociations']) },
    { key: 'external', amount: sumReported(sources, ['individuals', 'companies', 'other']) },
    { key: 'loans', amount: sumReported(sources, ['loans']) }
  ];
  const total = groups.reduce((sum, group) => sum + Math.max(0, group.amount ?? 0), 0);
  return groups.map(group => ({ ...group, share: total ? Math.max(0, group.amount ?? 0) / total : 0 }));
}

const partyById = new Map(Object.entries(partyBusinessIds).map(([party, id]) => [id, party]));

export function partyFundingRows(snapshot, { year, donorType = '', funding = '', partyId = '' }) {
  const annual = new Map((snapshot?.receipts || []).filter(row => row.year === year).map(row => [row.id, row]));
  const loans = new Map((snapshot?.partyLoans || []).filter(row => row.year === year).map(row => [row.id, row]));
  const rows = [];
  for (const id of new Set([...annual.keys(), ...loans.keys()])) {
    const party = partyById.get(id);
    if (!party || (partyId && partyId !== id)) continue;
    const receipt = annual.get(id), loan = loans.get(id);
    const detail = donorType ? receipt?.byDonorType?.[donorType] : receipt;
    if (funding === 'contributions' && !detail) continue;
    if (funding === 'loans' && !loan) continue;
    if (donorType && !detail && !loan) continue;
    rows.push({
      party, id, year, name: receipt?.recipient || loan?.recipient || party.toUpperCase(),
      contributions: detail?.amount ?? null, contributionCount: detail?.count ?? null,
      loans: loan?.amount ?? null, loanCount: loan?.count ?? null,
      donorTypes: receipt?.byDonorType || null, contributionSource: receipt?.source, loanSource: loan?.source
    });
  }
  return rows;
}

export function trackerRows(advance, final, today = helsinkiDate(), advanceAsOf = '') {
  if (today < elections2027.advanceStart || today >= elections2027.expiresFrom) return [];
  const filings = new Map((final || []).map(row => [row.key, { ...row, final: row, advance: null }]));
  for (const row of advance || []) {
    const existing = filings.get(row.key);
    if (existing && normalized(existing.name) === normalized(row.name)) existing.advance = row;
    else if (!existing && (today < elections2027.limitedFrom || advanceAsOf >= elections2027.limitedFrom)) {
      filings.set(row.key, { ...row, advance: row, final: null });
    }
  }
  return [...filings.values()];
}

export function campaignStats(rows) {
  const costs = rows.map(row => row.expenses).filter(Number.isFinite).sort((a, b) => a - b);
  const middle = Math.floor(costs.length / 2);
  const own = rows.filter(row => row.funding > 0 && Number.isFinite(row.fundingSources.own));
  const funding = own.reduce((sum, row) => sum + row.funding, 0);
  return {
    count: rows.length,
    medianExpenses: costs.length ? (costs[middle] + costs[Math.floor((costs.length - 1) / 2)]) / 2 : null,
    ownShare: funding ? own.reduce((sum, row) => sum + row.fundingSources.own, 0) / funding : null
  };
}
