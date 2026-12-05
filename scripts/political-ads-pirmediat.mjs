import { clean, dateFinnish, disclosed, euroCents, fundingOrigin, fundingType, htmlText, noticeId } from './political-ads-normalize.mjs';
import { readNoticePdf } from './political-ads-pdf.mjs';

const source = { slug: 'pirmediat', name: 'Pirmediat', url: 'https://pirmediat.fi/avoimuusilmoitus/' };
const labels = [
  ['sponsor', /^MAINOKSEN RAHOITTAJA$/u],
  ['payer', /^MAINOKSEN MAKSAJA(?:\s|$)/u],
  ['controller', /^MÄÄRÄYSVALTAA KÄYTTÄVÄ TAHO(?:\s|$)/u],
  ['purpose', /^MAINOKSEN AIHE$/u],
  ['process', /^MIHIN VAALEIHIN TAI LAINSÄÄDÄNTÖPROSESSIIN MAINOS LIITTYY\?/u],
  ['media', /^MISSÄ MEDIOISSA MAINOS JULKAISTAAN\?/u],
  ['start', /^MAINONTA ALKAA$/u],
  ['end', /^MAINONTA PÄÄTTYY$/u],
  ['adSpend', /^MAINOKSEEN KÄYTETTY RAHASUMMA(?:\s|$)/u],
  ['campaignSpend', /^KAMPANJAAN KÄYTETTY RAHASUMMA(?:\s|$)/u],
  ['method', /^RAHASUMMAN LASKENNASSA KÄYTETTY MENETELMÄ$/u],
  ['fundingType', /^RAHOITUKSEN TYYPPI$/u],
  ['fundingOrigin', /^RAHOITUKSEN LÄHDE$/u],
  [null, /^(?:SÄHKÖPOSTIOSOITE\b|POSTIOSOITE\b|LISÄTIEDOT$|Mainoksen tiedot$|Mainoksen rahoitus$|KOSKEEKO TÄMÄ AVOIMUUSILMOITUS\b|MITKÄ MAINOKSET KUULUVAT KAMPANJAAN\b)/u]
];

function parseIndex(html) {
  const article = /<article\b[^>]*>([\s\S]*?)<\/article>/iu.exec(html)?.[1];
  if (!article || !htmlText(article).includes('Poliittisten mainosten avoimuusilmoitukset')) {
    throw new Error('Pirmediat notice list was not found');
  }
  const urls = new Set();
  for (const [, href] of article.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/giu)) {
    const url = new URL(htmlText(href), source.url);
    if (url.origin === new URL(source.url).origin && /^\/wp-content\/uploads\/\d{4}\/\d{2}\/[^/]*avoimuusilmoitus[^/]*\.pdf$/iu.test(url.pathname) && !url.username && !url.password) {
      urls.add(url.href);
    }
  }
  if (!urls.size) throw new Error('Pirmediat registry has no readable PDF links');
  if (urls.size > 500) throw new Error('Pirmediat registry exceeds its refresh limit of 500 documents');
  return [...urls];
}

function extractFields(text) {
  if (!/^Poliittisen mainonnan avoimuusilmoitus Pirmediat Oy:n julkaisemissa medioissa$/mu.test(text)) {
    throw new Error('Pirmediat PDF has an unexpected disclosure form');
  }
  const fields = {};
  let active;
  for (const raw of text.split('\n')) {
    const line = clean(raw);
    const label = labels.find(([, pattern]) => pattern.test(line));
    if (label) {
      active = label[0];
      if (active) fields[active] = [];
    } else if (active && line && !/^(?:USEASSA ERI MEDIASSA\)|JOS KYSEESSÄ ON |TYHJÄ, JOS KYSEESSÄ ON )/u.test(line)) {
      fields[active].push(line);
    }
  }
  return Object.fromEntries(Object.entries(fields).map(([field, lines]) => [field, disclosed(lines.join(' ').replace(/-\s+(?=[A-ZÄÅÖ][a-zäöå])/gu, '-'))]));
}

function amountCents(value) {
  const amount = clean(value).replace(/\s*(?:\(EUR\)|euroa|e)\.?$/iu, '').replace(/€\.$/u, '€');
  return euroCents(amount.replace(/^(\d+)\.(\d{2})(\s*€)?$/u, '$1,$2$3'));
}

function parseNotice({ url, fields }) {
  const startDate = dateFinnish(fields.start);
  const endDate = dateFinnish(fields.end);
  if (!fields.sponsor || !startDate || !endDate || endDate < startDate) {
    throw new Error('Pirmediat PDF is missing valid sponsor or campaign dates');
  }
  const mediaBrands = fields.media?.split(',').map(clean).filter(Boolean) || [];
  const placement = `${fields.media || ''} ${fields.method || ''}`;
  const channels = [];
  if (/radio/iu.test(placement)) channels.push('radio');
  if (/printti|paperilehti|lehtimainoksen\b|printtilehti/iu.test(placement)) channels.push('print');
  return {
    id: noticeId(source.slug, url), publisherSlug: source.slug, noticeUrl: url,
    sponsorName: fields.sponsor, advertiserName: null, payerName: fields.payer ?? null,
    controllingEntity: fields.controller ?? null, businessId: null,
    publisherSpendCents: null, adSpendCents: amountCents(fields.adSpend), totalCampaignSpendCents: amountCents(fields.campaignSpend),
    fundingType: fundingType(fields.fundingType), fundingOrigin: fundingOrigin(fields.fundingOrigin), channels, mediaBrands,
    purpose: fields.purpose ?? null, electionOrProcess: fields.process ?? null, startDate, endDate
  };
}

export const pirmediatAdapter = {
  source,
  async fetchNotices(readPage, { previous } = {}) {
    const urls = parseIndex(await readPage(source.url));
    const previousRows = new Map((previous?.records || []).map(({ raw }) => [raw?.url, raw]));
    const rows = [];
    const issues = [];
    for (let offset = 0; offset < urls.length; offset += 4) {
      const batch = await Promise.all(urls.slice(offset, offset + 4).map(async url => {
        try {
          const row = { url, fields: extractFields(await readNoticePdf(readPage, url)) };
          parseNotice(row);
          return row;
        } catch (error) {
          issues.push(`${url}: ${error.message}`);
          return previousRows.get(url);
        }
      }));
      rows.push(...batch.filter(Boolean));
    }
    if (!rows.length) throw new Error(`Pirmediat disclosures could not be verified: ${issues.join('; ')}`);
    return issues.length ? { rows, warning: issues.join('; ') } : rows;
  },
  parseNotice
};
