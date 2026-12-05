import { clean, disclosed, httpUrl, isoDate, noticeRecord } from './political-ads-normalize.mjs';

const channels = new Set(['print', 'digital', 'tv', 'radio', 'audio', 'ooh', 'dooh', 'other']);
const textFields = ['sponsorName', 'payerName', 'advertiserName', 'controllingEntity', 'electionOrProcess', 'purpose', 'campaignName', 'mediaContext'];
const dateFields = ['startDate', 'endDate', 'publishedDate'];
const amounts = ['publisherSpendCents', 'adSpendCents', 'totalCampaignSpendCents'];

export function reviewedNotice(source, raw) {
  const url = httpUrl(raw.noticeUrl);
  if (!url) throw new Error(`${source.name}: a public notice URL is required`);
  const fields = {};
  for (const field of textFields) {
    const value = raw[field];
    if (value != null && typeof value !== 'string') throw new Error(`${source.name}: ${field} must be a string`);
    if (field !== 'sponsorName') fields[field] = disclosed(value);
  }
  const sponsor = disclosed(raw.sponsorName);
  if (!sponsor && !fields.payerName) throw new Error(`${source.name}: a disclosed payer or sponsor is required`);
  for (const field of dateFields) {
    fields[field] = isoDate(raw[field]);
    if (raw[field] != null && !fields[field]) throw new Error(`${source.name}: ${field} must use YYYY-MM-DD`);
  }
  if (fields.startDate && fields.endDate && fields.startDate > fields.endDate) throw new Error(`${source.name}: notice dates are out of order`);
  for (const field of amounts) {
    const value = raw[field];
    if (value != null && (!Number.isSafeInteger(value) || value < 0)) throw new Error(`${source.name}: ${field} must be a non-negative integer`);
    fields[field] = value ?? null;
  }
  const media = raw.mediaBrands ?? [];
  const placements = raw.channels ?? [];
  if (!Array.isArray(media) || media.some(name => typeof name !== 'string')) throw new Error(`${source.name}: mediaBrands must be an array of names`);
  if (!Array.isArray(placements) || placements.some(channel => !channels.has(channel))) throw new Error(`${source.name}: unknown ad channel`);
  const creative = httpUrl(raw.creativeUrl);
  if (raw.creativeUrl != null && !creative) throw new Error(`${source.name}: creativeUrl must be a public link to the original ad`);
  return noticeRecord(source, url.href, url.href, sponsor ?? fields.payerName, {
    ...fields, sponsorDisclosed: !!sponsor, channels: [...new Set(placements)], mediaBrands: [...new Set(media.map(clean).filter(Boolean))],
    creativeUrl: creative?.href ?? null
  });
}
