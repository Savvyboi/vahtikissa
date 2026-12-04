import { clean, disclosed, httpUrl, isoDate, noticeRecord } from './political-ads-normalize.mjs';

const origin = 'https://political-advertising.ec.europa.eu';
const api = `${origin}/public/api/political-advertisement`;
const source = { slug: 'eu_repository', name: 'EU', url: `${origin}/political/advertising/search` };
const pageSize = 20;
const pageLimit = 5;
const identifier = /^\d{6}-\d{6}-\d{6}$/u;

function officialCountry(value) {
  return clean(typeof value === 'string' ? value : value?.code || value?.key || value?.countryCode).toUpperCase();
}

function isFinnishNotice(detail) {
  const election = officialCountry(detail.vote?.countryCode);
  const legislation = officialCountry(detail.legislativeProcess?.politicalAdvertInitiativeCountry);
  if (election === 'FI' || legislation === 'FI') return true;
  if (election || (legislation && legislation !== 'EU')) return false;
  const sponsor = detail.sponsor?.transparencyNoticeEntity;
  if (officialCountry(sponsor?.establishmentAddress?.country) === 'FI') return true;
  return ['FI', 'SV'].includes(detail.originalLanguage?.toUpperCase()) && /\b(?:suomi|finland|eduskuntavaalit|finlands riksdagsval)\b/iu.test(detail.title || '');
}

async function fetchNotices(readPage) {
  const session = { page: source.url, cookies: new Map() };
  await readPage(source.url, { session });
  const rows = new Map();
  let complete = false;
  for (let page = 0; page < pageLimit; page++) {
    const result = await readPage(`${api}/search`, { format: 'json', session, jsonBody: {
      criteria: {}, isLaunched: true,
      pagination: { sortField: 'publicationDate', sortOrder: 'DESC', totalElements: 0, numberElements: pageSize, page },
      searchResults: [], interfaceLanguage: 'EN'
    } });
    if (!Array.isArray(result?.content) || typeof result.last !== 'boolean') throw new Error('EU repository search format changed');
    for (const summary of result.content) {
      if (!identifier.test(summary.identifier || '')) throw new Error('EU repository notice identifier format changed');
      if (!rows.has(summary.identifier)) rows.set(summary.identifier, summary);
    }
    if (result.last) {
      complete = true;
      break;
    }
  }

  const relevant = [];
  for (const [id] of rows) {
    const detail = await readPage(`${api}/${id}/en`, { format: 'json', session });
    if (detail?.identifier !== id) throw new Error('EU repository detail does not match the search result');
    if (isFinnishNotice(detail)) relevant.push(detail);
  }
  return complete ? relevant : { rows: relevant, complete, warning: 'Checked the latest 100 EU search results' };
}

function actorName(entity) {
  const value = entity?.transparencyNoticeEntity;
  return disclosed([value?.businessName, value?.legalName, value?.individualName].find(name => typeof name === 'string' && name.trim()));
}

function amount(funding) {
  if (funding?.currency?.code !== 'EUR' || typeof funding.amount !== 'number' || funding.amount < 0) return null;
  const cents = Math.round(funding.amount * 100);
  return Number.isSafeInteger(cents) ? cents : null;
}

function parseNotice(detail) {
  const id = detail.identifier;
  const funding = detail.funding?.politicalAdvertisementFundingDetail;
  const campaign = detail.funding?.campaignFundingDetail;
  const noticeUrl = `${origin}/political/advertising/details/${id}`;
  const image = detail.politicalAdImage;
  const imageUrl = Number.isSafeInteger(image?.id) && image.id > 0 && /^image\/(?:png|jpeg|webp)$/iu.test(image.mimeType || '')
    ? `${origin}/public/api/attachment/${image.id}` : null;
  const nature = { PUBLIC: 'public', PRIVATE: 'private', PUBLIC_AND_PRIVATE: 'mixed' };
  const origins = { EU: 'EU', NON_EU: 'non-EU', EU_AND_NON_EU: 'mixed' };
  return noticeRecord(source, noticeUrl, id, actorName(detail.sponsor), {
    payerName: actorName(detail.payingEntity),
    controllingEntity: detail.controllingEntity?.isControlledByAnotherEntity ? actorName(detail.controllingEntity) : null,
    adSpendCents: amount(funding), totalCampaignSpendCents: amount(campaign),
    fundingType: Object.hasOwn(nature, funding?.nature?.name) ? nature[funding.nature.name] : null,
    fundingOrigin: Object.hasOwn(origins, funding?.origin?.name) ? origins[funding.origin.name] : null,
    publishedDate: isoDate(detail.publicationDate?.slice(0, 10)),
    startDate: isoDate(detail.intendedStartPublicationDate?.slice(0, 10)), endDate: isoDate(detail.intendedEndPublicationDate?.slice(0, 10)),
    purpose: disclosed(detail.title), electionOrProcess: disclosed(detail.vote?.name || detail.legislativeProcess?.legislativeInitiativeName),
    channels: detail.offlineAd === false ? ['digital'] : [], creativeUrl: httpUrl(detail.linkUrl)?.href ?? imageUrl
  });
}

export const euRepositoryAdapter = { source, fetchNotices, parseNotice };
