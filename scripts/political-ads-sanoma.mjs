import { clean, disclosed, fundingOrigin, fundingType, hash, isoDate } from './political-ads-normalize.mjs';

const source = { slug: 'sanoma', name: 'Sanoma Media Finland', url: 'https://avoimuusrekisteri.sanoma.fi/' };
const pageSize = 100;
const maxPages = 100;
const detailBatch = 10;
const newestDetails = 5;
const types = new Map([['Party', 'party'], ['Candidate', 'politician'], ['Company', 'organisation']]);

function publicActors(actors) {
  if (!Array.isArray(actors)) return [];
  return actors.flatMap(({ Name, BusinessId, AdvertiserType }) => {
    const name = disclosed(Name);
    return name ? [{ name, businessId: /^\d{7}-\d$/u.test(clean(BusinessId)) ? clean(BusinessId) : null, type: types.get(AdvertiserType) ?? null }] : [];
  });
}

function publicFields(row, detailed = false) {
  const id = clean(row?.Id).toLowerCase();
  const sponsors = publicActors(row?.Advertisers);
  if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/u.test(id) || !sponsors.length) {
    throw new Error('Invalid published Sanoma notice');
  }
  return {
    id, sponsors, payers: publicActors(row.Payers), parentCompanies: publicActors(row.ParentCompanies),
    campaignName: disclosed(row.AdNameOrIdentifier), media: disclosed(row.TargetMedias), publishedDate: isoDate(row.PublishedDate),
    channels: [row.IsMediaPrint === true && 'print', row.IsMediaTV === true && 'tv', row.IsMediaRadio === true && 'radio', row.IsMediaDigi === true && 'digital'].filter(Boolean),
    ...(detailed ? {
      purpose: disclosed(row.Purpose), electionOrProcess: disclosed(row.RelatedElectionOrLegislation),
      startDate: isoDate(row.StartDate), endDate: isoDate(row.EndDate), adAmount: row.TotalAmount, campaignAmount: row.CampaignTotalAmount,
      fundingType: fundingType(row.FundingType), fundingOrigin: fundingOrigin(row.FundingOrigin)
    } : {})
  };
}

async function readRegister(readPage) {
  const rows = new Map();
  for (let page = 1; page <= maxPages; page++) {
    const url = new URL('/api/AdRegistrations/public', source.url);
    url.search = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    const listing = await readPage(url.href, { format: 'json' });
    const items = Array.isArray(listing) ? listing : listing?.items;
    const total = Array.isArray(listing) ? items.length : listing?.total;
    if (!Array.isArray(items) || !Number.isSafeInteger(total) || total < 0
        || (!Array.isArray(listing) && (listing.page !== page || !Number.isSafeInteger(listing.pageSize) || listing.pageSize < 1))) {
      throw new Error('Unrecognised Sanoma register page');
    }
    for (const item of items) {
      const summary = publicFields(item);
      if (rows.has(summary.id)) throw new Error(`Sanoma register repeated notice ${summary.id}`);
      rows.set(summary.id, summary);
    }
    if (rows.size >= total) return [...rows.values()];
    if (!items.length) throw new Error('Sanoma register ended before the reported total');
  }
  throw new Error('Sanoma register exceeded the pagination limit');
}

async function fetchNotices(readPage, { previous } = {}) {
  const summaries = await readRegister(readPage);
  const cached = new Map((previous?.records ?? []).map(({ notice, raw }) => {
    const saved = notice ?? parseNotice(raw);
    return [saved.id, saved];
  }));
  const rows = summaries.map(summary => {
    const summaryHash = hash(summary);
    const saved = cached.get(`${source.slug}-${summary.id}`);
    const cachedNotice = saved?.sanomaSummaryHash === summaryHash ? saved : null;
    return { summary, summaryHash, cachedNotice, detailCheckedAt: cachedNotice?.detailCheckedAt ?? null };
  });
  const rotation = rows.slice(newestDetails).sort((a, b) => (a.detailCheckedAt || '').localeCompare(b.detailCheckedAt || ''));
  const batch = [...rows.slice(0, newestDetails), ...rotation.slice(0, detailBatch - newestDetails)];
  for (const row of batch) {
    const { id } = row.summary;
    row.detailCheckedAt = new Date().toISOString();
    try {
      const url = new URL(`/api/AdRegistrations/${id}`, source.url);
      const detail = publicFields(await readPage(url.href, { format: 'json' }), true);
      if (detail.id !== id || !detail.publishedDate) continue;
      row.detail = detail;
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      // The public index remains useful when the individual record cannot be loaded.
    }
  }
  return rows;
}

function names(actors) {
  return [...new Set(actors.map(actor => actor.name))].join(' · ') || null;
}

function reportedType(actors) {
  const type = actors[0]?.type;
  return type && actors.every(actor => actor.type === type) ? type : null;
}

function cents(value) {
  if (typeof value !== 'number' || value < 0) return null;
  const minor = Math.round(value * 100);
  return Number.isSafeInteger(minor) ? minor : null;
}

function parseNotice({ summary, summaryHash = hash(summary), detail, detailCheckedAt = null, cachedNotice }) {
  if (!detail && cachedNotice) return { ...cachedNotice, detailCheckedAt };
  const { id, sponsors, payers, parentCompanies, campaignName, media, publishedDate, channels } = detail || summary;
  const url = new URL('/published', source.url);
  url.searchParams.set('id', id);
  return {
    id: `${source.slug}-${id}`, publisherSlug: source.slug, noticeUrl: url.href,
    sponsorName: names(sponsors), payerName: names(payers), advertiserName: null, controllingEntity: names(parentCompanies),
    businessId: sponsors.length === 1 ? sponsors[0].businessId : null,
    reportedSponsorType: reportedType(sponsors), reportedPayerType: reportedType(payers),
    campaignName, purpose: detail?.purpose ?? null, electionOrProcess: detail?.electionOrProcess ?? null,
    startDate: detail?.startDate ?? null, endDate: detail?.endDate ?? null, publishedDate, channels,
    mediaBrands: media ? media.split(/\s*[,;]\s*/u).filter(Boolean) : [],
    publisherSpendCents: null, adSpendCents: cents(detail?.adAmount), totalCampaignSpendCents: cents(detail?.campaignAmount),
    fundingType: detail?.fundingType ?? null, fundingOrigin: detail?.fundingOrigin ?? null, detailLevel: detail ? 'full' : 'summary',
    sanomaSummaryHash: summaryHash, detailCheckedAt
  };
}

export const sanomaAdapter = { source, fetchNotices, parseNotice };
