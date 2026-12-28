import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { helsinkiDay } from '../../app-utils.js';
import { businessId } from '../../campaign-finance-data.js';
import { normalizeBusinessId, normalizeMpId } from '../lib/normalize.mjs';

const DATA = new URL('../../data/', import.meta.url);
const OUT = new URL('finance/', DATA);
const MEMBER_URL = 'https://www.eduskunta.fi/fi/kansanedustajat-ja-toimielimet/kansanedustajat/';
const COMMITTEES_URL = 'https://www.eduskunta.fi/fi/kansanedustajat-ja-toimielimet/valiokunnat';
const BOARD = /(?<![\p{L}\p{M}])(?:(?:alue|kaupungin|kunnan)?hallituksen|hallintoneuvoston|johtokunnan|johtoryhmän)\s+(?:vara)?(?:puheenjohtaja|jäsen|pj)(?![\p{L}\p{M}])/iu;
const POSITION = /(?<![\p{L}\p{M}])(?:(?:(?:alue|kaupungin|kunnan)?valtuuston|valtuuskunnan|edustajiston|puoluehallituksen)\s+(?:\d\.\s*)?)?(?:vara)?(?:puheenjohtaja|jäsen|pj)(?![\p{L}\p{M}])/iu;
const WORK = /(?<![\p{L}\p{M}])(?:toimitusjohtaja|toiminimiyrittäjä|maatalousyrittäjä|metsätalousyrittäjä|elinkeinonharjoittaja|sairaanhoitaja|ylilääkäri|lääkäri|yliopisto-opettaja|opettaja|professori|apteekkari|päätoimittaja|yrittäjä)(?![\p{L}\p{M}])/iu;
const OWNER = /(?<![\p{L}\p{M}])(?:(?:pää|osa)?omistaja|(?:pää|osa)?omistus|omistusosuus|osakas)(?![\p{L}\p{M}])/iu;
const ROLE_CATEGORIES = /^(?:Hallinto- ja luottamustehtävät|Ammatin ja elinkeinon harjoittaminen|Palkatut toimet|Valtion, kunnan ja muiden julkisyhteisöjen virat|Muut sidonnaisuudet)/u;
const INACTIVE = /\b(?:entinen|päättynyt|päättyi|aiemmin|luopunut|lopettanut|työvapaa\p{L}*|virkavapaa\p{L}*)\b|\bei (?:toimi\p{L}*|aktiiv\p{L}*)|\basti\b|\b(?:19|20)\d{2}\s*[–-]\s*(?:19|20)\d{2}\b/iu;
const CORPORATE = /(?:^|\s)(?:oyj?|abp?|ky|tmi|osk)(?=\s|$)/iu;
const BUSINESS_ID = /\b(?:y-tunnus\s*[:=]?\s*(?:FI\s*)?(\d{7}-?\d)|(\d{7}-\d))\b/iu;
const EURO_AMOUNT = /(?<![\d.,])(\d+(?:\s\d{3})*(?:[,.]\d{2})?)\s*(?:euroa|€)(?![\p{L}\p{N}])/giu;
const DOMAINS = [
  { id: 'health', label: { fi: 'Sosiaali- ja terveyspalvelut', sv: 'Social- och hälsovårdstjänster', en: 'Social and healthcare services' }, committees: ['STV01'],
    pattern: /(?<![\p{L}\p{M}])(?:HUS(?:-yhtymä)?|hyvinvointialu\p{L}*|terveydenhuol\p{L}*|sairaala\p{L}*|sairaanhoito\p{L}*|lääkär\p{L}*|lääke\p{L}*valmist\p{L}*|apteek\p{L}*|hoivapalvel\p{L}*|terveyspalvel\p{L}*|sosiaalipalvel\p{L}*|sjukhus\p{L}*|hälsovård\p{L}*)(?![\p{L}\p{M}])/iu },
  { id: 'education', label: { fi: 'Koulutus ja tutkimus', sv: 'Utbildning och forskning', en: 'Education and research' }, committees: ['SIV01'],
    pattern: /(?<![\p{L}\p{M}])(?:yliopisto\p{L}*|ammattikorkeakoulu\p{L}*|yrkeshögskol\p{L}*|universitet\p{L}*|koulutuskeskus\p{L}*|korkeakouluopet\p{L}*)(?![\p{L}\p{M}])/iu },
  { id: 'culture', label: { fi: 'Kulttuuritoiminta', sv: 'Kulturverksamhet', en: 'Cultural activity' }, committees: ['SIV01'],
    pattern: /(?<![\p{L}\p{M}])(?:teatteri\p{L}*|kansallisooppera\p{L}*|museo\p{L}*)(?![\p{L}\p{M}])/iu },
  { id: 'farming', label: { fi: 'Maa- ja metsätalous', sv: 'Jord- och skogsbruk', en: 'Agriculture and forestry' }, committees: ['MMV01'],
    pattern: /(?<![\p{L}\p{M}])(?:maatalou\p{L}*|metsätalou\p{L}*|maatilayrity\p{L}*|kalatalou\p{L}*|kalast\p{L}*|Lantbruk\p{L}*|jordbruk\p{L}*|skogsbruk\p{L}*)(?![\p{L}\p{M}])/iu },
  { id: 'transport', label: { fi: 'Liikenne', sv: 'Trafik', en: 'Transport' }, committees: ['LIV01'],
    pattern: /(?<![\p{L}\p{M}])(?:VR(?:-Yhtymä)?|rautatieliikenn\p{L}*|rautatiet\p{L}*|raitiotie\p{L}*|joukkoliiken\p{L}*|satama\p{L}*|lentoliiken\p{L}*|järnväg\p{L}*)(?![\p{L}\p{M}])/iu },
  { id: 'broadcast', label: { fi: 'Radio ja televisio', sv: 'Radio och television', en: 'Radio and television' }, committees: ['LIV01'],
    pattern: /(?<![\p{L}\p{M}])(?:Yleisradio|Yle|Rundradion|radiotoiminta\p{L}*|televisiotoiminta\p{L}*)(?![\p{L}\p{M}])/iu },
  { id: 'finance', label: { fi: 'Rahoitus- ja vakuutustoiminta', sv: 'Finansiering och försäkring', en: 'Financial and insurance activities' }, committees: ['TAV01','VAV01'],
    pattern: /(?<![\p{L}\p{M}])(?:Finnvera\p{L}*|säästöpank(?!\p{L}*säätiö)\p{L}*|osuuspank(?!\p{L}*säätiö)\p{L}*|vakuutusyhtiö\p{L}*|rahoituspalvel\p{L}*|pankkitoimin\p{L}*|rahoituslait\p{L}*)(?![\p{L}\p{M}])/iu },
  { id: 'energy', label: { fi: 'Energiatalous', sv: 'Energihushållning', en: 'Energy economy' }, committees: ['TAV01'],
    pattern: /(?<![\p{L}\p{M}])(?:energiantuot\p{L}*|energiayhtiö\p{L}*|energiasäätiö\p{L}*|sähköverk\p{L}*|kaukolämpö\p{L}*|tuulivoim\p{L}*|ydinvoim\p{L}*|Helen\s+Oy|Fingrid\s+Oyj)(?![\p{L}\p{M}])/iu },
  { id: 'environment', label: { fi: 'Luonnon- ja ympäristönsuojelu', sv: 'Natur- och miljöskydd', en: 'Nature and environmental protection' }, committees: ['YMV01'],
    pattern: /(?<![\p{L}\p{M}])(?:WWF(?:\s+Suomi)?|luonnonsuojelu\p{L}*|ympäristönsuojelu\p{L}*|jätehuol\p{L}*|naturskydd\p{L}*)(?![\p{L}\p{M}])/iu }
];

const text = value => String(value ?? '').normalize('NFC').trim();
const compact = value => text(value).replace(/\s+/gu, ' ');
const organizationKey = value => compact(value).toLocaleLowerCase('fi').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const languagePair = (fi, sv) => sv && sv !== fi ? { fi, sv } : { fi };
const rolePart = value => compact(value).replace(/^[\s,:;()\-–]+|[\s,:;()\-–.]+$/gu, '');

function organizationRegistry(lobbying) {
  const registry = new Map();
  for (const row of lobbying || []) {
    const key = organizationKey(row.actor);
    const id = businessId(normalizeBusinessId(row.companyId));
    if (!key || !id) continue;
    if (!registry.has(key)) registry.set(key, new Map());
    const matches = registry.get(key);
    if (!matches.has(id)) matches.set(id, new Set());
    if (row.industry) matches.get(id).add(compact(row.industry));
  }
  return registry;
}

function parseRole(description) {
  const role = BOARD.exec(description) || WORK.exec(description) || OWNER.exec(description) || POSITION.exec(description);
  if (!role) {
    // A named company alone is common under paid work. Its presence does
    // not identify a particular position or warrant a committee badge.
    const name = rolePart(description.split(',')[0]);
    return /^(?:[\p{L}\d.&' -]+)\s(?:oyj?|abp?|tmi|ky|osk|r\.?[yf]|sr)$/iu.test(name)
      ? { organization: name } : {};
  }
  const cleanSide = value => rolePart(value
    .replace(BUSINESS_ID, '')
    .replace(/[\s,]+(?:alue|kaupungin|kunnan)?valtuutettu\s+ja\s*$/iu, '')
    .replace(/\b(?:alkaen|lähtien|vuodesta|vuoden|\d{1,2}\.\d{1,2}\.\d{4}|\d{4}\s*[-–](?:\s*\d{4})?).*$/iu, '')
    .replace(/^(?:yrityksen|yritys\s*:|osakeyhtiön)\s+/iu, '')
    .replace(/\s+(?:\d+(?:[.,]\d+)?\s*%|\d+\s*kpl)\s*$/iu, '')
    .replace(/:n\s*$/iu, ''));
  const before = cleanSide(description.slice(0, role.index));
  const after = cleanSide(description.slice(role.index + role[0].length));
  const organization = /^(?:maa\s*[-–]?\s*ja|ja|sekä)$/iu.test(before) ? after : before || after;
  if (/(?:\bsekä\b|\bja$|\baluksi$|\bsaakka$)|\b(?:jäsen|hallitus|puheenjohtaja|pj)\b/iu.test(organization)) return {};
  return { role: role[0], organization: organization && /\p{L}/u.test(organization) ? organization : '' };
}

function categoryFor(source, organization, role) {
  if (source.type === 'income') return 'income';
  if (/merkittävät velat/u.test(source.category)) return 'debts';
  if (/merkittävät.*omistukset/u.test(source.category)) return 'holdings';
  if (/(?:valtuus|kunnan|kaupungin|alue)hallitu|(?:kunnan|kaupungin|alue)valtuus|\b(?:kunta|kaupunki)\b|\bhyvinvointialu\p{L}*/iu.test(`${role || ''} ${organization || ''}`)) return 'municipal';
  if (/(?:^|\s)(?:r\.?[yf]|sr|säätiö)(?=\s|$)/iu.test(organization || '')) return 'ngo';
  if (CORPORATE.test(organization || '') || /^(?:Ammatin ja elinkeinon|Palkatut toimet yksityisissä)/u.test(source.category)) return 'corporate';
  return 'other';
}

function currentCommitteeSeats(profile, date) {
  if (profile.status !== 'Nykyinen' || !date) return [];
  const seats = new Map();
  for (const seat of profile.committees || []) {
    if (!/^[A-Z]{2,3}V01$/u.test(seat.id) || !seat.from || seat.from > date || (seat.to && seat.to <= date)) continue;
    const existing = seats.get(seat.id);
    if (!existing || seat.from > existing.from) seats.set(seat.id, seat);
  }
  return [...seats.values()];
}

function structuredEntry(row, seats, registry) {
  const description = text(row.description);
  const paragraphs = description.split(/\r?\n/u).map(compact).filter(Boolean);
  const singleLine = paragraphs.length === 1 && !/[;]/u.test(paragraphs[0]);
  const parsed = singleLine ? parseRole(paragraphs[0]) : {};
  const { role } = parsed;
  // The holdings field also includes flats, land and other non-company assets.
  const organization = OWNER.test(role || '') && !CORPORATE.test(parsed.organization || '')
    && !BUSINESS_ID.test(description) ? '' : parsed.organization;
  const business = organization ? BUSINESS_ID.exec(description) : null;
  const explicitId = businessId(normalizeBusinessId(business?.[1] || business?.[2]));
  const matches = registry.get(organizationKey(organization));
  const exactId = business ? explicitId : (matches?.size === 1 ? matches.keys().next().value : '');
  const industries = matches?.get(exactId);
  const industry = industries?.size === 1 ? industries.values().next().value : '';
  const category = categoryFor(row, organization, role);
  const amounts = row.type === 'income' ? [...description.matchAll(EURO_AMOUNT)] : [];
  const income = amounts.length === 1 ? Number(amounts[0][1].replace(/\s/gu, '').replace(',', '.')) : null;
  const result = {
    id: row.id,
    category,
    sourceCategory: languagePair(row.category, row.categorySv),
    description: languagePair(description, text(row.descriptionSv)),
    ...(role ? { role } : {}),
    ...(organization ? { organization } : {}),
    ...(exactId ? { businessId: exactId } : {}),
    ...(income != null ? { incomeReported: income } : {})
  };
  const paidWork = role && WORK.test(role) && /^(?:Palkatut toimet|Valtion, kunnan ja muiden julkisyhteisöjen virat|Ammatin ja elinkeinon harjoittaminen)/u.test(row.category);
  const enterprise = paidWork || (role && BOARD.test(role));
  if (row.type !== 'interest' || !enterprise || !ROLE_CATEGORIES.test(row.category) || INACTIVE.test(description)) return result;

  const overlaps = [];
  for (const domain of DOMAINS) {
    const relevant = seats.filter(seat => domain.committees.includes(seat.id));
    if (!relevant.length) continue;
    const sourceTerm = domain.pattern.exec(organization || '')?.[0]
      || (paidWork ? domain.pattern.exec(role)?.[0] : '');
    const industryTerm = !sourceTerm && domain.pattern.exec(industry)?.[0];
    if (!sourceTerm && !industryTerm) continue;
    relevant.forEach(seat => overlaps.push({
      committeeId: seat.id, domain: domain.id, evidence: sourceTerm || industryTerm,
      evidenceSource: sourceTerm ? 'declaration' : 'registerIndustry'
    }));
  }
  if (overlaps.length) result.overlaps = overlaps;
  return result;
}

export function buildInterests(influence, profiles) {
  const committeeAsOf = helsinkiDay(profiles.metadata?.generatedAt);
  const registry = organizationRegistry(influence.lobbying);
  const byMember = new Map();
  for (const row of influence.interests || []) {
    const id = normalizeMpId(row.mpId);
    if (!id || !Number.isInteger(row.year) || row.year < 1907 || !['interest', 'income'].includes(row.type)) continue;
    if (!byMember.has(id)) byMember.set(id, []);
    byMember.get(id).push(row);
  }
  const committees = new Map();
  const members = {};
  for (const [memberId, profile] of Object.entries(profiles.members || {})) {
    const id = normalizeMpId(memberId);
    if (!id) continue;
    const seats = currentCommitteeSeats(profile, committeeAsOf);
    const rows = byMember.get(id) || [];
    const latestYear = type => rows.reduce((year, row) => row.type === type ? Math.max(year, row.year) : year, 0) || null;
    const interestYear = latestYear('interest');
    const incomeYear = latestYear('income');
    const entries = rows.filter(row => row.declared && text(row.description) && row.year === (row.type === 'interest' ? interestYear : incomeYear))
      .map(row => structuredEntry(row, seats, registry));
    for (const seat of seats) {
      if (!committees.has(seat.id)) committees.set(seat.id, { id: seat.id, name: seat.name, members: [] });
      const overlapCount = entries.filter(entry => entry.overlaps?.some(overlap => overlap.committeeId === seat.id)).length;
      committees.get(seat.id).members.push({ id: memberId, role: seat.role, from: seat.from, overlapCount });
    }
    members[memberId] = {
      interestYear,
      incomeYear,
      sourceUrl: `${MEMBER_URL}${id}/sidonnaisuudet`,
      entries
    };
  }
  return {
    version: 1,
    metadata: {
      interestsAsOf: helsinkiDay(influence.metadata?.generatedAt),
      committeeAsOf,
      committeeUrl: COMMITTEES_URL
    },
    domains: Object.fromEntries(DOMAINS.map(domain => [domain.id, domain.label])),
    members,
    committees: [...committees.values()].sort((a, b) => a.name.fi.localeCompare(b.name.fi, 'fi'))
  };
}

export async function writeInterests() {
  const [influence, profiles] = await Promise.all(['influence.json', 'member-profiles.json']
    .map(async name => JSON.parse(await readFile(new URL(name, DATA), 'utf8'))));
  const output = buildInterests(influence, profiles);
  const file = new URL('mp-interests.json', OUT);
  const temporary = new URL(`mp-interests.json.${process.pid}.tmp`, OUT);
  await mkdir(OUT, { recursive: true });
  await writeFile(temporary, JSON.stringify(output) + '\n');
  await rename(temporary, file);
  console.log(`Interests: ${Object.keys(output.members).length} MPs and ${output.committees.length} committees.`);
  return output;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await writeInterests();
