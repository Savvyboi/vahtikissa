import { clean, dateFinnish, disclosed, euroCents, fundingOrigin, fundingType, htmlText, noticeId } from './political-ads-normalize.mjs';
import { readNoticePdf } from './political-ads-pdf.mjs';

const source = { slug: 'radiomedia', name: 'RadioMedia', url: 'https://radiomedia.fi/avoimuusilmoitukset' };

function parseIndex(html) {
  if (!html.includes('disclosure-statement-list') || !html.includes('Selaa avoimuusilmoituksia')) {
    throw new Error('RadioMedia notice list was not found');
  }
  const links = html.matchAll(/<a\b[^>]*\bclass\s*=\s*["'][^"']*\bdisclosure-statement-list-item-pdf\b[^"']*["'][^>]*>/giu);
  const urls = Array.from(links, ([anchor]) => {
    const href = /\bhref\s*=\s*["']([^"']+)["']/iu.exec(anchor)?.[1];
    if (!href) throw new Error('RadioMedia notice has no PDF link');
    const url = new URL(htmlText(href), source.url);
    if (url.origin !== new URL(source.url).origin || !/^\/media\/[\w-]+\.pdf$/iu.test(url.pathname) || url.username || url.password) {
      throw new Error('RadioMedia notice has an unexpected PDF URL');
    }
    return url.href;
  });
  return [...new Set(urls)];
}

function partyNames(section) {
  if (!section || /^Ei erillisiä maksajia\.?\s*$/iu.test(section)) return [];
  return [...section.matchAll(/^([^\n]+)\nTyyppi\s/gmu)].map(([, name]) => clean(name));
}

function extractFields(text) {
  const sponsorSection = /^Rahoittajat \(mainostajat\)\n([\s\S]+?)\nMaksajat \(mikäli eri kuin rahoittaja\)/mu.exec(text)?.[1];
  const payerSection = /^Maksajat \(mikäli eri kuin rahoittaja\)\n([\s\S]+?)\nMainoksen tiedot$/mu.exec(text)?.[1];
  const sponsors = partyNames(sponsorSection);
  const payers = partyNames(payerSection);
  const period = /^Mainonta-aika\s+(\d{1,2}\.\d{1,2}\.\d{4})\s*[-–—]\s*(\d{1,2}\.\d{1,2}\.\d{4})(?:\s|$)/mu.exec(text);
  if (!sponsors.length || !period || !payerSection || (!payers.length && !/^Ei erillisiä maksajia\.?\s*$/iu.test(payerSection))) {
    throw new Error('RadioMedia PDF is missing sponsor, payer, or campaign date information');
  }
  const line = label => disclosed(text.split('\n').find(row => row.startsWith(`${label} `))?.slice(label.length + 1));
  return {
    sponsors, payers, startDate: dateFinnish(period[1]), endDate: dateFinnish(period[2]),
    campaignName: line('Nimi / tunniste'), purpose: line('Tarkoitus'), electionOrProcess: line('Vaali tai lainsäädäntö'),
    adSpendCents: euroCents(/^Mainontaan käytetty\s+kokonaissumma\s*\(€\)\s+([^\n]+)/mu.exec(text)?.[1]),
    totalCampaignSpendCents: euroCents(/^Mainoskampanjan kokonaissumma\s*\(€\)\s+([^\n]+)/mu.exec(text)?.[1]),
    fundingType: fundingType(line('Rahoituksen tyyppi')), fundingOrigin: fundingOrigin(line('Rahoituksen lähde'))
  };
}

function parseNotice({ url, fields }) {
  if (!fields.startDate || !fields.endDate || fields.endDate < fields.startDate) throw new Error('Invalid RadioMedia campaign dates');
  return {
    id: noticeId(source.slug, url), publisherSlug: source.slug, noticeUrl: url,
    sponsorName: fields.sponsors.join(' / '), advertiserName: null, payerName: fields.payers.join(' / ') || null,
    controllingEntity: null, businessId: null,
    publisherSpendCents: null, adSpendCents: fields.adSpendCents, totalCampaignSpendCents: fields.totalCampaignSpendCents,
    fundingType: fields.fundingType, fundingOrigin: fields.fundingOrigin, channels: ['radio'], mediaBrands: [],
    purpose: fields.purpose || fields.campaignName, campaignName: fields.campaignName, electionOrProcess: fields.electionOrProcess,
    startDate: fields.startDate, endDate: fields.endDate
  };
}

export const radioMediaAdapter = {
  source,
  async fetchNotices(readPage) {
    const urls = parseIndex(await readPage(source.url));
    const rows = [];
    for (const url of urls) rows.push({ url, fields: extractFields(await readNoticePdf(readPage, url)) });
    return rows;
  },
  parseNotice
};
