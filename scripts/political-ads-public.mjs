import { classifyAdFunding } from './political-ads-actors.mjs';
import { hash, httpUrl, isoDate } from './political-ads-normalize.mjs';
import { sources } from './political-ads-sources.mjs';

const sourceSlugs = new Set(sources.map(({ slug }) => slug));
const textFields = ['sponsorName', 'payerName', 'advertiserName', 'controllingEntity', 'businessId', 'campaignName',
  'purpose', 'electionOrProcess', 'mediaContext', 'fundingType', 'fundingOrigin', 'reportedSponsorType', 'reportedPayerType', 'detailLevel'];
const fields = {
  id: value => typeof value === 'string' && /^[a-z\d_-]+$/u.test(value),
  publisherSlug: value => sourceSlugs.has(value),
  noticeUrl: publicLink,
  creativeUrl: publicLink,
  channels: textList,
  mediaBrands: textList,
  startDate: isoDate,
  endDate: isoDate,
  publishedDate: isoDate,
  publisherSpendCents: amount,
  adSpendCents: amount,
  totalCampaignSpendCents: amount,
  includesVat: boolean,
  sponsorDisclosed: boolean,
  detailCheckedAt: timestamp,
  sanomaSummaryHash: value => typeof value === 'string' && /^[a-f\d]{64}$/u.test(value)
};
for (const field of textFields) fields[field] = value => typeof value === 'string';

function publicLink(value) {
  return typeof value === 'string' && httpUrl(value);
}

function textList(value) {
  return Array.isArray(value) && value.every(item => typeof item === 'string');
}

function amount(value) {
  return Number.isSafeInteger(value) && value >= 0;
}

function boolean(value) {
  return typeof value === 'boolean';
}

function timestamp(value) {
  return typeof value === 'string' && /^\d{4}-\d\d-\d\dT/u.test(value) && Number.isFinite(Date.parse(value));
}

export function publicNotice(record) {
  if (!record || typeof record.id !== 'string' || !record.id.startsWith(`${record.publisherSlug}-`)
    || !record.sponsorName?.length || !record.noticeUrl || !Array.isArray(record.channels) || !Array.isArray(record.mediaBrands)) {
    throw new Error('Invalid political ad notice');
  }
  const notice = {};
  for (const [field, valid] of Object.entries(fields)) {
    const value = record[field];
    if (value === undefined) continue;
    if (value !== null && !valid(value)) throw new Error(`Invalid political ad field ${field} on ${record.id}`);
    notice[field] = value;
  }
  return notice;
}

export function normalizePublishedAds(snapshot) {
  // The official repository can legitimately have no Finnish notices yet.
  const emptyRepository = snapshot?.notices?.length === 0 && snapshot.sources?.length === 1
    && snapshot.sources[0]?.slug === 'eu_repository' && snapshot.sources[0]?.noticeCount === 0;
  if (snapshot?.version !== 1 || !Array.isArray(snapshot.sources) || !Array.isArray(snapshot.notices)
    || (!snapshot.notices.length && !emptyRepository)
    || (!timestamp(snapshot.updatedAt) && !(emptyRepository && snapshot.updatedAt === null))) {
    throw new Error('Invalid published political ads snapshot');
  }
  const state = { version: 1, sources: {} };
  for (const source of snapshot.sources) {
    if (!sourceSlugs.has(source?.slug) || Object.hasOwn(state.sources, source.slug)
      || !Number.isSafeInteger(source.noticeCount) || source.noticeCount < 0
      || (source.checkedAt !== null && !timestamp(source.checkedAt))
      || !['ok', 'error', 'partial', 'manual', 'not-configured'].includes(source.status)) {
      throw new Error('Invalid published political ads source');
    }
    state.sources[source.slug] = {
      status: source.status, checkedAt: source.checkedAt, updatedAt: snapshot.updatedAt, records: []
    };
  }
  const ids = new Set();
  for (const row of snapshot.notices) {
    const notice = publicNotice(row);
    const source = state.sources[notice.publisherSlug];
    if (!source || ids.has(notice.id)) throw new Error('Invalid published political ads notice IDs');
    source.records.push({ notice, contentHash: publicNoticeHash(notice) });
    ids.add(notice.id);
  }
  if (snapshot.sources.some(source => state.sources[source.slug].records.length !== source.noticeCount)) {
    throw new Error('Published political ads source counts do not match the notices');
  }
  return state;
}

export function officialAds(snapshot) {
  const sources = snapshot.sources.filter(source => source.slug === 'eu_repository');
  const notices = snapshot.notices.filter(notice => notice.publisherSlug === 'eu_repository');
  return { version: snapshot.version, updatedAt: notices.length ? snapshot.updatedAt : null, sources, notices };
}

export function publicNoticeHash(notice) {
  const { sanomaSummaryHash, detailCheckedAt, ...content } = notice;
  return hash(Object.fromEntries(Object.entries(content).sort(([a], [b]) => a.localeCompare(b))));
}

export function politicalAdsSnapshot(state) {
  const notices = [];
  let updatedAt = null;
  const coverage = sources.map(({ ingestion, ...metadata }) => {
    const info = state.sources[metadata.slug];
    const records = info?.records || [];
    const full = records.filter(({ notice }) => notice.detailLevel === 'full').length;
    const detailCoverage = records.some(({ notice }) => notice.detailLevel === 'summary') ? { full, total: records.length } : null;
    for (const { notice } of records) {
      const projection = publicNotice(notice);
      notices.push({ ...projection, fundingActor: classifyAdFunding(projection) });
    }
    if (info?.updatedAt && (!updatedAt || info.updatedAt > updatedAt)) updatedAt = info.updatedAt;
    return {
      ...metadata, status: info?.status || (ingestion === 'manual' ? 'manual' : 'not-configured'),
      checkedAt: info?.checkedAt ?? null, noticeCount: records.length,
      ...(detailCoverage ? { detailCoverage } : {})
    };
  });
  return { version: 1, updatedAt, sources: coverage, notices };
}
