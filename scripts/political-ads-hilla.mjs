import { clean, disclosed, euroCents, isoDate } from './political-ads-normalize.mjs';

const source = { slug: 'hilla', name: 'Hilla Group', url: 'https://avoimuusilmoitus.hillagroup.fi/' };
const pageSize = 100;
const maxNotices = 10_000;
const channelTypes = new Map([
  ['print', 'print'], ['tv', 'tv'], ['radio', 'radio'], ['audio', 'audio'], ['dooh', 'dooh'], ['ooh', 'ooh'],
  ['banner_display', 'digital'], ['native_article', 'digital'], ['online', 'digital'], ['social_media', 'digital']
]);
const fundingTypes = new Map([['Public', 'public'], ['Private', 'private'], ['Both', 'mixed']]);
const fundingOrigins = new Map([['EU', 'EU'], ['NonEU', 'non-EU'], ['Both', 'mixed']]);

async function fetchNotices(readPage) {
  const rows = new Map();
  for (let offset = 0; ; ) {
    const url = new URL('/api/ilmoitukset', source.url);
    url.search = new URLSearchParams({ limit: String(pageSize), status: 'published', offset: String(offset) });
    const { data, pagination } = await readPage(url.href, { format: 'json' });
    if (!Array.isArray(data) || pagination?.offset !== offset || pagination.returned !== data.length
        || !Number.isSafeInteger(pagination.total) || pagination.total < 0 || pagination.total > maxNotices) {
      throw new Error('Unrecognised Hilla register page');
    }
    for (const row of data) {
      const notice = publicFields(row);
      if (rows.has(notice.number)) throw new Error(`Hilla register repeated notice ${notice.number}`);
      rows.set(notice.number, notice);
    }
    offset += data.length;
    if (offset >= pagination.total) return [...rows.values()];
    if (!data.length) throw new Error('Hilla register ended before the reported total');
  }
}

function publicFields(row) {
  const number = clean(row.number);
  const sponsor = disclosed(row.advertiser?.name);
  if (!/^\d{1,10}$/u.test(number) || row.status !== 'published' || !sponsor || !row.campaign || !row.financing) {
    throw new Error('Invalid published Hilla notice');
  }
  const { campaign, financing } = row;
  // The listing API also returns submission contact details that are absent from the public notice.
  return {
    number, sponsor, payer: disclosed(row.payer?.name), controllingEntity: disclosed(row.parentCompany?.name),
    businessId: /\bY[‐‑–-]tunnus\s*:?\s*(\d{7}-\d)\b/iu.exec(row.advertiser.notes || '')?.[1] ?? null,
    campaignName: disclosed(campaign.name), purpose: disclosed(campaign.purpose), electionOrProcess: disclosed(campaign.related),
    startDate: isoDate(campaign.startDate), endDate: isoDate(campaign.endDate), publishedDate: isoDate(row.publishedAt),
    mediaContext: disclosed(campaign.mediaChannels), channelCodes: Array.isArray(campaign.adChannels) ? campaign.adChannels : [],
    adAmount: financing.totalAmount, campaignAmount: financing.campaignAmount, fundingType: financing.fundingType, fundingOrigin: financing.origin
  };
}

function channelsFor({ channelCodes, mediaContext }) {
  const channels = new Set(channelCodes.map(channel => channelTypes.get(channel)).filter(Boolean));
  const text = clean(mediaContext).toLocaleLowerCase('fi');
  if (/\bprintti|sanomalehd/u.test(text)) channels.add('print');
  if (/\b(?:digitaalinen|digi|verkko|instagram|facebook|somemainos|sosiaalisen median)/u.test(text)) channels.add('digital');
  if (/\b(?:dooh|digitaalinen ulkomain)/u.test(text)) channels.add('dooh');
  else if (/\b(?:ooh|ulkomain|valomainostaulu)/u.test(text)) channels.add('ooh');
  if (/\bradio/u.test(text)) channels.add('radio');
  if (/\b(?:tv\b|televisio)/u.test(text)) channels.add('tv');
  return [...channels];
}

function parseNotice(row) {
  const { number, sponsor, payer, controllingEntity, businessId, campaignName, purpose, electionOrProcess, startDate, endDate, publishedDate, mediaContext } = row;
  return {
    id: `${source.slug}-${number}`, publisherSlug: source.slug, noticeUrl: new URL(`/POL_${number}`, source.url).href,
    sponsorName: sponsor, payerName: payer, advertiserName: null, controllingEntity, businessId,
    campaignName, purpose, electionOrProcess, startDate, endDate, publishedDate, mediaContext,
    mediaBrands: [], channels: channelsFor(row), publisherSpendCents: null,
    adSpendCents: euroCents(row.adAmount), totalCampaignSpendCents: euroCents(row.campaignAmount),
    fundingType: fundingTypes.get(row.fundingType) ?? null, fundingOrigin: fundingOrigins.get(row.fundingOrigin) ?? null
  };
}

export const hillaAdapter = { source, fetchNotices, parseNotice };
