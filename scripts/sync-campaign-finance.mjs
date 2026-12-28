import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  VTV, businessId, candidateDatasets, cleanText, elections2027, expires2023,
  helsinkiDate, normalized, partyBusinessIds, partyDatasets, trackerRows
} from '../campaign-finance-data.js';
import { createMpResolver } from '../etl/lib/normalize.mjs';
import { linkDonorStatements } from '../etl/pipelines/experts.mjs';
import { publicInfluence, readPolicy } from '../etl/lib/editorial.mjs';
import { addLobbyingEvidence, donorType, electionParties, validBusinessId } from './campaign-finance-evidence.mjs';

const root = new URL('../', import.meta.url);
const output = new URL('data/campaign-finance.json', root);
const partyStatements = VTV + '/en/frontpage/politicalpartyfunding/political-party-funding-disclosures/politicalpartysfinancialstatements';
const candidateFilings = VTV + '/fi/index/vaalirahoitus/ilmoituksetvaaleittain';
const cachedFile = (directory, name) => readFile(resolve(directory, name), 'utf8');

export function vtvLinks(html, base) {
  return [...new Set([...html.matchAll(/\bhref="([^"]+)"/giu)].map(match => {
    try { return new URL(match[1].replaceAll('&amp;', '&'), base); } catch { return null; }
  }).filter(url => url?.origin === VTV).map(url => url.href))];
}

// The candidate exports quote fields with apostrophes. Party exports use standard CSV quoting.
export function readVtvCsv(csv) {
  const text = csv.replace(/^\uFEFF/u, '').replace(/\r\n?/gu, '\n');
  const quote = text.startsWith("'") ? "'" : '"';
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index], next = text[index + 1];
    if (quoted) {
      if (char === quote && next === quote) {
        field += quote;
        index++;
      } else if (char === quote && (next === ';' || next === '\n' || next === undefined)) {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === quote && field === '') {
      quoted = true;
    } else if (char === ';' || char === '\n') {
      row.push(cleanText(field));
      field = '';
      if (char === '\n') {
        if (row.some(Boolean)) rows.push(row);
        row = [];
      }
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error('Unclosed quoted field in VTV CSV');
  if (row.length || field) rows.push([...row, cleanText(field)]);
  if (!rows.length) throw new Error('Empty VTV CSV');
  return rows;
}

const headerKey = value => normalized(value).normalize('NFD').replace(/\p{Mark}/gu, '');
const date = value => {
  const match = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/u.exec(value);
  return match ? [match[3], match[2].padStart(2, '0'), match[1].padStart(2, '0')].join('-') : null;
};

function cents(value) {
  const formatted = String(value ?? '').replace(/&(?:nbsp|#160|#8239);|\s/gu, '').replace(',', '.');
  return /^-?\d+(?:\.\d{1,2})?$/u.test(formatted) ? Math.round(Number(formatted) * 100) : null;
}

// One campaign summary reports thousandths of a euro. Handle fractional
// cents here only. Itemised loan descriptions can use a thousands separator.
function summaryCents(value) {
  const parts = /^(-?)(\d+),(\d{2})(\d)$/u.exec(value);
  if (!parts) return cents(value);
  return (parts[1] ? -1 : 1) * (Number(parts[2] + parts[3]) + Number(parts[4] >= '5'));
}

const expenseKeys = ['press', 'radio', 'television', 'online', 'otherMedia', 'outdoor', 'print', 'design', 'events', 'fundraising', 'other'];
const fundingKeys = ['own', 'loans', 'individuals', 'companies', 'party', 'partyAssociations', 'other', 'transferred'];

export function parseCandidates(csv, elections, year, type) {
  const [header, ...rows] = readVtvCsv(csv);
  const keys = header.map(headerKey);
  const find = prefix => keys.findIndex(key => key.startsWith(prefix));
  const expenses = find('vaalikampanjan kulut yhteensa');
  const funding = find('vaalikampanjan rahoitus yhteensa');
  const expenseIndexes = ['sanoma-', 'radio', 'televisio', 'tietoverkot', 'muut viestintavalineet', 'ulkomainonta', 'vaalilehtien', 'mainonnan suunnittelu', 'vaalitilaisuudet', 'vastikeellisen tuen hankintakulut', 'muut kulut'].map(find);
  const fundingIndexes = fundingKeys.map((_, index) => find(`2.${index + 1} rahoitus sisaltaa`));
  const districts = new Map(elections.districts.map(row => [normalized(row.name.fi.replace(/^VP\d+\s*/u, '')), row.code.slice(0, 2)]));
  const resultById = new Map(elections.candidates.map(item => [item.id.slice(0, 2) + item.id.slice(-4), item]));
  if (keys[0] !== 'ehdokasnumero' || keys[1] !== 'etunimet' || keys[2] !== 'sukunimi' || !keys[4].startsWith('vaalipiiri') || keys[5] !== 'puolue' || expenses === -1 || funding === -1) {
    throw new Error(`Unexpected candidate CSV columns for ${year} ${type}`);
  }
  const records = new Map();
  for (const row of rows) {
    const [number, first, last, , district, sourceParty, filed, amended] = row;
    const districtId = districts.get(normalized(district));
    if (!districtId || !/^\d{1,4}$/u.test(number) || !first || !last || row.length !== header.length) {
      throw new Error(`Unrecognised or shifted candidate row in ${year} ${type}`);
    }
    const padded = number.padStart(4, '0');
    const key = districtId + padded;
    if (records.has(key)) throw new Error(`Duplicate candidate number and district in ${year} ${type}: ${key}`);
    const name = `${first} ${last}`;
    const result = year === 2023 ? resultById.get(key) : null;
    if (result && !sameCandidate(result.name, first, last)) throw new Error(`Result identity mismatch: ${key}`);
    const party = sourceParty.toUpperCase() === 'LIIK' ? 'LIIKE' : sourceParty.toUpperCase();
    records.set(key, {
      key, year, number: Number(number), name, first, last, district, districtId, party, filed: date(filed), amended: date(amended),
      expenses: summaryCents(row[expenses]), funding: summaryCents(row[funding]),
      expensesByType: Object.fromEntries(expenseKeys.map((key, index) => [key, summaryCents(row[expenseIndexes[index]])])),
      fundingSources: Object.fromEntries(fundingKeys.map((key, index) => [key, summaryCents(row[fundingIndexes[index]])])),
      resultId: result?.id ?? null, votes: result?.votes ?? null,
      source: `${candidateFilings}/eduskuntavaalit${year}/${districtId}/${padded}/${type === 'advance' ? 'ennakkoilmoitus' : 'vaalirahoitusilmoitus'}.html`
    });
  }
  return [...records.values()];
}

function nameTokens(value) {
  return normalized(value).replace(/["“”()]/gu, ' ').split(/\s+/u).filter(Boolean);
}

function sameCandidate(result, first, last) {
  const resultTokens = nameTokens(result);
  const lastTokens = nameTokens(last);
  return lastTokens.every((word, index) => resultTokens[index] === word)
    && resultTokens.slice(lastTokens.length).some(word => nameTokens(first).includes(word));
}

export function parseCandidateDonations(csv, candidates) {
  const [header, ...rows] = readVtvCsv(csv);
  if (headerKey(header[1]) !== 'tukijan y-tunnus/yhdistysrekisterinumero jos on' || headerKey(header[8]) !== 'tuen maara') {
    throw new Error('Unexpected VTV candidate donation CSV columns');
  }
  const byName = new Map(candidates.map(candidate => [normalized([candidate.first, candidate.last, candidate.district, candidate.party].join('|')), candidate.key]));
  const donations = [];
  for (const row of rows) {
    if (row.length !== 13) continue;
    const [organisation, rawId, first, last, , category, , , amount, recipientFirst, recipientLast, district, sourceParty] = row;
    const person = [first, last].filter(Boolean).join(' ');
    const name = person || organisation;
    const value = cents(amount);
    if (!name || !value || !/^2\.[3-8]$/u.test(category)) continue;
    const type = donorType(category, organisation, person);
    const id = type === 'individual' ? '' : validBusinessId(rawId);
    const party = sourceParty.toUpperCase() === 'LIIK' ? 'LIIKE' : sourceParty.toUpperCase();
    const candidateKey = byName.get(normalized([recipientFirst, recipientLast, district, party].join('|')));
    if (candidateKey) donations.push({ name, candidateKey, amount: value, transferred: category === '2.8', donorType: type, ...(id && { id }) });
  }
  return donations;
}

export function parsePartyReceipts(csv, year, url) {
  const [header, ...rows] = readVtvCsv(csv);
  if (header.length !== 17 || !headerKey(header[3]).includes('ilmoittajan rekisteritunnus') || !headerKey(header[8]).includes('tuen maara')) {
    throw new Error(`Unexpected party CSV columns for ${year}`);
  }
  const totals = new Map();
  for (const row of rows) {
    const [, , recipient, id, , supportYear, organisation, , orgAmount, , givenName, surname, , personAmount] = row;
    // Export rows often repeat the contribution amount in both amount columns.
    let amount = cents(organisation ? orgAmount : personAmount);
    const extra = row.length - header.length;
    // A bare semicolon in an organisation name can shift its ID and amount to the right.
    if (organisation && amount === null && extra > 0 && businessId(row[7 + extra])) {
      amount = cents(row[8 + extra]);
    }
    if (!recipient || supportYear !== year || !Number.isFinite(amount) || !(organisation || givenName || surname)) continue;
    const key = id || normalized(recipient);
    const current = totals.get(key) ?? { id, recipient, year: Number(year), amount: 0, count: 0, source: url };
    current.amount += amount;
    current.count++;
    if (Number(year) >= 2025) {
      current.byDonorType ??= {};
      const type = organisation ? 'organization' : 'individual';
      current.byDonorType[type] ??= { amount: 0, count: 0 };
      current.byDonorType[type].amount += amount;
      current.byDonorType[type].count++;
    }
    totals.set(key, current);
  }
  return [...totals.values()];
}

export function parsePartyLoans(csv, year, url) {
  const [header, ...rows] = readVtvCsv(csv);
  if (header.length !== 11 || !headerKey(header[3]).includes('ilmoittajan rekisteritunnus')
    || !headerKey(header[9]).includes('lainan maara')) {
    throw new Error(`Unexpected VTV party loan CSV columns for ${year}`);
  }
  const totals = new Map();
  for (const row of rows) {
    const [, , recipient, id, , loanYear] = row;
    if (loanYear !== String(year)) continue;
    // VTV warns that an unquoted semicolon in free text can shift later columns.
    const amounts = row.slice(9, -1).map(cents).filter(Number.isSafeInteger);
    if (!recipient || row.length < header.length || amounts.length !== 1) {
      throw new Error(`Unexpected VTV party loan row for ${year}`);
    }
    const key = id || normalized(recipient);
    const total = totals.get(key) ?? { id, recipient, year: Number(year), amount: 0, count: 0, source: url };
    total.amount += amounts[0];
    total.count++;
    totals.set(key, total);
  }
  if (rows.length && !totals.size) throw new Error(`Party loans for ${year} contain no valid rows`);
  return [...totals.values()];
}

export function parsePartyStatement(html, id, party, year, url) {
  const summary = html.split('id="rahoituksen-yhteenveto"')[1]?.split('</table>')[0];
  const identity = html.split('id="ilmoittajan-tiedot"')[1]?.split('</table>')[0];
  if (!summary || !identity?.includes(`>${id}</td>`)) throw new Error(`Unrecognised VTV party statement for ${party}`);
  const amounts = [...summary.matchAll(/<td\b[^>]*class="[^"]*\brahasumma\b[^"]*"[^>]*>([^<]*)<\/td>/gu)].map(match => cents(match[1]));
  if (amounts.length < 2 || !amounts.slice(0, 2).every(Number.isFinite)) throw new Error(`Missing statement totals for ${party}`);
  return { id, party, year, expenses: amounts[0], funding: amounts[1], source: url };
}

async function fetchVtv(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000), cache: 'no-store' });
  if (!response.ok) throw new Error(`VTV returned HTTP ${response.status} for ${url}`);
  return response.text();
}

async function collect(items, load) {
  const records = [];
  for (let index = 0; index < items.length; index += 4) {
    records.push(...await Promise.all(items.slice(index, index + 4).map(load)));
  }
  return records.filter(Boolean);
}

function candidateFile(links, year, kind, prefix = '') {
  return links.find(url => new URL(url).pathname.endsWith(`/${prefix}E_${kind}_eduskuntavaalit${year}.csv`));
}

async function loadCandidateData(links, elections, get) {
  const candidate = candidateFile(links, 2023, 'VI');
  const donor = candidateFile(links, 2023, 'VI', 'RAHOITUSRIVIT_');
  if (!candidate || !donor) throw new Error('VTV candidate or donor export is missing');
  const candidates = parseCandidates(await get(candidate, 'candidate'), elections, 2023, 'final');
  if (candidates.length < 273 || candidates.filter(row => row.resultId).length !== elections.candidates.length) {
    throw new Error('The 2023 VTV snapshot has fewer than 273 disclosures or is missing elected results.');
  }
  const contributions = parseCandidateDonations(await get(donor, 'donors'), candidates);
  if (!contributions.length) throw new Error('Candidate contribution export contains no matching named rows');
  return { candidates, contributions };
}

async function loadTrackerFile(links, elections, get, type) {
  const url = candidateFile(links, 2027, type === 'advance' ? 'EI' : 'VI');
  return url ? parseCandidates(await get(url, '2027-' + type), elections, 2027, type) : null;
}

export function linkMembers(candidates, members, profiles, { overrides, parties = new Map() } = {}) {
  const resolveMp = createMpResolver(members.map(member => ({ ...member, party: parties.get(String(member.id)) || member.party })),
    { profiles, overrides });
  const proposed = candidates.map(row => resolveMp(row.name || `${row.first || ''} ${row.last || ''}`, row.party, row.district));
  const counts = new Map();
  for (const id of proposed) if (id) counts.set(id, (counts.get(id) || 0) + 1);
  return candidates.map(({ mpId, ...row }, index) => {
    const id = proposed[index];
    return counts.get(id) === 1 ? { ...row, mpId: id } : row;
  });
}

export function pruneFinance(snapshot, today) {
  const candidates = today < expires2023 && Array.isArray(snapshot.candidates) ? snapshot.candidates : [];
  const keys = new Set(candidates.map(row => row.key));
  const contributions = snapshot.contributions ?? snapshot.donations;
  const tracker = snapshot.tracker || {};
  const rows = trackerRows(tracker.advances, tracker.finals, today, tracker.advanceAsOf);
  return {
    version: 2,
    generatedAt: snapshot.generatedAt,
    sources: snapshot.sources,
    years: snapshot.years,
    receipts: snapshot.receipts,
    loanYears: snapshot.loanYears || [],
    partyLoans: snapshot.partyLoans || [],
    statements: snapshot.statements,
    candidates,
    ...(candidates.length && snapshot.candidateCoverage && { candidateCoverage: snapshot.candidateCoverage }),
    ...(candidates.length && snapshot.lobbyingCoverage && { lobbyingCoverage: snapshot.lobbyingCoverage }),
    contributions: Array.isArray(contributions)
      ? contributions.filter(row => keys.has(row.candidateKey)) : candidates.length ? null : [],
    tracker: {
      advances: rows.flatMap(row => row.advance ? [row.advance] : []),
      finals: rows.flatMap(row => row.final ? [row.final] : []),
      advanceAsOf: tracker.advanceAsOf || ''
    }
  };
}

const isRecentYear = year => year >= 2025;

async function loadPartyReceipts(links, get, prior, selectYear) {
  const files = new Map(links.flatMap(url => {
    const match = /\/(\d{4})_ajantasaiset_ilmoitukset\.csv$/u.exec(new URL(url).pathname);
    return match && selectYear(Number(match[1])) ? [[Number(match[1]), url]] : [];
  }));
  if (prior?.years.some(year => !files.has(year))) throw new Error('Previously published years are missing');
  if (!files.size) throw new Error('No VTV annual party contributions CSVs found');
  const years = await collect([...files], async ([year, url]) => {
    const csv = await get(url, 'party' + year);
    const totals = parsePartyReceipts(csv, String(year), url);
    // VTV also publishes a header-only annual file for 2010. Never replace
    // previously observed contributions with an empty or malformed export.
    if (!totals.length && (year !== 2010 || readVtvCsv(csv).length > 1 || prior?.receipts.some(row => row.year === year))) {
      throw new Error(`Party receipts for ${year} contain no valid rows`);
    }
    return { year: Number(year), totals };
  });
  return { years: years.map(row => row.year).sort((a, b) => b - a), receipts: years.flatMap(row => row.totals) };
}

function priorReceipts(snapshot, selectYear) {
  const years = snapshot.years?.filter(selectYear);
  return years?.length ? { years, receipts: (snapshot.receipts || []).filter(row => selectYear(row.year)) } : null;
}

async function loadPartyLoans(links, get, currentYear) {
  const years = [2026, 2025].filter(year => year <= currentYear);
  const datasets = await collect(years, async year => {
    const url = links.find(link => new URL(link).pathname.endsWith(`/${year}_ajantasaiset_ilmoitukset_lainat.csv`));
    if (!url) throw new Error(`No VTV party loans CSV for ${year}`);
    return parsePartyLoans(await get(url, 'loans' + year), year, url);
  });
  return { loanYears: years, partyLoans: datasets.flat() };
}

async function loadPartyStatements(get) {
  return collect(Object.entries(partyBusinessIds), async ([party, id]) => {
    const url = `${partyStatements}/2023/${id}/P_VI_EV2023.html`;
    return parsePartyStatement(await get(url, 'statement-' + party), id, party, 2023, url);
  });
}

const readJSON = async url => JSON.parse(await readFile(url, 'utf8'));

async function previousSnapshot(file, publishedURL) {
  try { return await readJSON(file); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (!publishedURL) return {};
  try {
    const response = await fetch(publishedURL, { signal: AbortSignal.timeout(10_000), cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const prior = await response.json();
    if (typeof prior.generatedAt !== 'string' || !Array.isArray(prior.years) || !Array.isArray(prior.statements)) {
      throw new Error('Unexpected finance snapshot');
    }
    return prior;
  } catch (error) {
    console.warn('Previous published finance snapshot unavailable:', error.message);
    return {};
  }
}

export async function syncCampaignFinance({
  directory, now = new Date(), publishedURL, outputFile = output, retentionOnly = false,
  get = directory ? (url, name) => cachedFile(directory, name) : fetchVtv
} = {}) {
  const today = helsinkiDate(now), checkedAt = now.toISOString();
  const prior = await previousSnapshot(outputFile, publishedURL);
  const sources = { ...prior.sources };
  const track = async (key, load, fallback) => {
    const updatedAt = sources[key]?.updatedAt || (fallback != null ? prior.generatedAt : null) || null;
    try {
      const data = await load();
      sources[key] = data == null ? { checkedAt, updatedAt, state: 'pending' }
        : { checkedAt, updatedAt: checkedAt, state: 'current' };
      return data ?? fallback;
    } catch (error) {
      sources[key] = { checkedAt, updatedAt, state: updatedAt ? 'retained' : 'unavailable' };
      console.warn(`${key}: ${error.message}`);
      return fallback;
    }
  };
  let snapshot = prior;
  if (!retentionOnly) {
    const elections = await readJSON(new URL('data/elections-2023.json', root));
    const track2027 = today >= elections2027.advanceStart && today < elections2027.expiresFrom;
    const links = today < expires2023 || track2027
      ? Promise.resolve().then(() => get(candidateDatasets, 'index')).then(html => vtvLinks(html, candidateDatasets))
      : Promise.resolve([]);
    const partyLinks = Promise.resolve().then(() => get(partyDatasets, 'parties')).then(html => vtvLinks(html, partyDatasets));
    const historic = year => !isRecentYear(year);
    const priorHistoric = priorReceipts(prior, historic);
    const priorRecent = priorReceipts(prior, isRecentYear);
    // A malformed historical dataset must not prevent refreshing the recent disclosures.
    const [candidates, annual, recentAnnual, loans, statements, advance, final] = await Promise.all([
      today < expires2023 ? track('candidates', async () => {
        const next = await loadCandidateData(await links, elections, get);
        if (prior.contributions?.length && next.contributions.length < prior.contributions.length * 0.9) {
          throw new Error('Named contribution export shrank unexpectedly');
        }
        return next;
      },
        prior.candidates?.length ? { candidates: prior.candidates, contributions: prior.contributions } : null) : null,
      track('annual', async () => loadPartyReceipts(await partyLinks, get, priorHistoric, historic), priorHistoric),
      track('recentAnnual', async () => loadPartyReceipts(await partyLinks, get, priorRecent, isRecentYear), priorRecent),
      track('loans', async () => loadPartyLoans(await partyLinks, get, Number(today.slice(0, 4))),
        prior.loanYears?.length ? { loanYears: prior.loanYears, partyLoans: prior.partyLoans } : null),
      track('statements', () => loadPartyStatements(get), prior.statements?.length ? prior.statements : null),
      track2027 ? track('advance', async () => loadTrackerFile(await links, elections, get, 'advance'), prior.tracker?.advances) : null,
      track2027 ? track('final', async () => loadTrackerFile(await links, elections, get, 'final'), prior.tracker?.finals) : null
    ]);
    const years = [...(recentAnnual?.years || []), ...(annual?.years || [])];
    const receipts = [...(recentAnnual?.receipts || []), ...(annual?.receipts || [])];
    snapshot = { generatedAt: checkedAt, sources, years, receipts, ...loans, ...candidates, statements: statements || [], tracker: {
      advances: advance || [], finals: final || [],
      advanceAsOf: sources.advance?.state === 'current' && !directory ? today : prior.tracker?.advanceAsOf || ''
    } };
    if (snapshot.candidates?.length) {
      const [parliament, profiles, overrides, snapshotInfluence] = await Promise.all([
        readJSON(new URL('data/parliament.json', root)), readJSON(new URL('data/member-profiles.json', root)),
        readJSON(new URL('etl/config/mp_overrides.json', root)), readJSON(new URL('data/influence.json', root))
      ]);
      const influence = publicInfluence(snapshotInfluence, await readPolicy());
      snapshot.candidates = linkMembers(snapshot.candidates, parliament.members, profiles.members,
        { overrides, parties: electionParties(parliament) });
      const matched = new Set(snapshot.candidates.map(candidate => candidate.mpId));
      const sitting = parliament.members.filter(member => profiles.members[member.id]?.status === 'Nykyinen');
      const unmatched = sitting.filter(member => !matched.has(String(member.id)));
      snapshot.candidateCoverage = { matched: sitting.length - unmatched.length, sitting: sitting.length };
      if (unmatched.length) console.warn(`Sitting MPs without a matched VTV filing: ${unmatched.length}/${sitting.length}`,
        unmatched.map(member => member.id).join(', '));
      if (Array.isArray(snapshot.contributions)) {
        snapshot.contributions = addLobbyingEvidence(snapshot.contributions, snapshot.candidates, parliament.members, influence);
        const directory = new URL('data/lawmaking/', root);
        const index = await readJSON(new URL('committee_experts.json', directory));
        const years = new Set(Object.values(index.byMatter).flatMap(item => item.years));
        const statements = await Promise.all([...years].map(year => readJSON(new URL('experts-' + year + '.json', directory))));
        snapshot.contributions = linkDonorStatements(snapshot.contributions, snapshot.candidates, profiles.members, statements.flatMap(s => s.rows));
        const from = influence.lobbying.map(row => row.period?.start).filter(Boolean).sort()[0];
        const through = influence.lobbying.map(row => row.period?.end).filter(Boolean).sort().at(-1);
        snapshot.lobbyingCoverage = { from, through, generatedAt: influence.metadata.generatedAt, source: influence.metadata.transparencySource };
      }
    }
  }
  snapshot = pruneFinance({ years: [], receipts: [], statements: [], ...snapshot }, today);
  const temp = new URL(`campaign-finance.json.${process.pid}.tmp`, outputFile);
  try {
    await writeFile(temp, JSON.stringify(snapshot) + '\n');
    await rename(temp, outputFile);
  } finally {
    await rm(temp, { force: true });
  }
  console.log(`Campaign finance: ${snapshot.candidates.length} candidate filings, ${snapshot.years.length} annual datasets and ${snapshot.statements.length} party statements.`);
  return snapshot;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const directory = process.argv.find(arg => arg.startsWith('--from='))?.slice('--from='.length);
  syncCampaignFinance({ directory, publishedURL: process.env.PUBLISHED_FINANCE_URL,
    retentionOnly: process.argv.includes('--retention-only') }).catch(error => {
    console.error(error.message, fileURLToPath(output)); process.exitCode = 1;
  });
}
