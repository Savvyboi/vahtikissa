import { applyCollection, collectionState } from './collection-tools.js';

export const defaultAdsSort = 'date-desc';
export const defaultAdsSpend = 'ad';
export const adSpendFields = { publisher: 'publisherSpendCents', ad: 'adSpendCents', campaign: 'totalCampaignSpendCents' };

const sortFields = {
  date: row => row.date,
  published: row => row.notice.publishedDate,
  name: row => row.notice.sponsorName,
  source: row => row.source,
  topic: row => row.notice.electionOrProcess || row.notice.campaignName || row.notice.purpose,
  ...Object.fromEntries(Object.entries(adSpendFields).map(([scope, field]) => [scope, row => row.notice[field]]))
};

export const adActorType = notice => notice.fundingActor?.type || 'unclassified';
const searchText = value => String(value ?? '').normalize('NFKC').toLocaleLowerCase('fi').replace(/\s+/gu, ' ').trim();
const searchWords = value => searchText(value).split(/\s+/u).filter(Boolean);

export function indexAdNotices(notices, sourceFor) {
  return notices.map(notice => {
    const source = sourceFor(notice.publisherSlug);
    const actors = [notice.sponsorName, notice.advertiserName, notice.payerName, notice.controllingEntity, notice.businessId];
    const campaign = [notice.purpose, notice.electionOrProcess, notice.campaignName];
    return {
      notice, source,
      date: notice.startDate || notice.endDate || '',
      terms: searchText([...actors, ...campaign, notice.mediaContext, source, ...notice.mediaBrands].filter(Boolean).join(' ')),
      actors: searchText(actors.filter(Boolean).join(' ')),
      campaign: searchText(campaign.filter(Boolean).join(' '))
    };
  });
}

function cents(input) {
  const value = Number(String(input).replace(',', '.'));
  return Math.round(value * 100);
}

export function invalidAdRange({ from, to, min, max }) {
  if (from && to && from > to) return 'date';
  if ([min, max].some(value => value && (!/^\d+(?:[,.]\d{1,2})?$/u.test(value) || !Number.isSafeInteger(cents(value))))
    || (min && max && cents(min) > cents(max))) return 'spend';
  return '';
}

export function selectAdNotices(rows, filters, lang) {
  const query = searchWords(filters.q);
  const actor = searchWords(filters.actor);
  const topic = searchWords(filters.topic);
  const scope = Object.hasOwn(adSpendFields, filters.scope) ? filters.scope : defaultAdsSpend;
  const amountField = adSpendFields[scope];
  const min = filters.min ? cents(filters.min) : null;
  const max = filters.max ? cents(filters.max) : null;
  const filtered = rows.filter(({ notice, terms, actors, campaign }) => {
    const earliest = filters.dateby === 'published' ? notice.publishedDate : notice.startDate || notice.endDate;
    const latest = filters.dateby === 'published' ? notice.publishedDate : notice.endDate || notice.startDate;
    const amount = notice[amountField];
    return (!filters.funder || filters.funder === adActorType(notice))
      && (!filters.publisher || filters.publisher === notice.publisherSlug)
      && (!filters.channel || notice.channels.includes(filters.channel))
      && (!filters.outlet || notice.mediaBrands.includes(filters.outlet))
      && (!filters.funding || filters.funding === (notice.fundingType || 'unknown'))
      && (!filters.origin || filters.origin === (notice.fundingOrigin || 'unknown'))
      && (!filters.creative || (filters.creative === 'yes') === Boolean(notice.creativeUrl))
      && (!filters.from || (latest && latest >= filters.from))
      && (!filters.to || (earliest && earliest <= filters.to))
      && (min === null || (Number.isSafeInteger(amount) && amount >= min))
      && (max === null || (Number.isSafeInteger(amount) && amount <= max))
      && query.every(word => terms.includes(word))
      && actor.every(word => actors.includes(word))
      && topic.every(word => campaign.includes(word));
  });
  const [sortKey, direction] = (filters.sort || defaultAdsSort).split('-');
  const order = Object.hasOwn(sortFields, sortKey) ? sortKey : 'date';
  return applyCollection(filtered, collectionState(order, direction === 'asc' ? 'asc' : 'desc'), {
    sorts: [{ key: order, value: sortFields[order] }]
  }, lang);
}
