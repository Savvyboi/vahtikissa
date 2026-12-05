import { createHash } from 'node:crypto';
import { dateFinnish, htmlText, noticeId } from './political-ads-normalize.mjs';

const source = { slug: 'bauer_audio', name: 'Bauer Media Audio', url: 'https://www.bauermedia.fi/avoimuusilmoitus/' };

// Transcribed from the published notice images. A new or revised image needs its own review.
const uusimaa = 'Perussuomalaisten Uudenmaan piiri ry';
const keskiUusimaa = 'Perussuomalaisten Keski-Uudenmaan aluevaltuustoryhmä';
const confirmedRegistryNotice = {
  url: 'https://purkki.bauermedia.fi/wl/?id=xzuZraujsGKELNdtq7wbuFQ8chceTJ0A',
  startDate: '2026-12-10', endDate: '2026-12-24'
};
const reviewedImages = new Map([
  ['1f4f37b600e3c3b514a9ebc356649ea729de5561bd575cab6f1a669f500b1827', {
    sponsorName: uusimaa, businessId: '2613048-7', campaignName: 'Eduskuntavaalit 2027',
    purpose: 'Yleismainonta eduskuntavaaleja varten', electionOrProcess: 'Eduskuntavaalit 2027',
    startDate: '2026-12-10', endDate: '2026-12-23', adSpendCents: 812487, totalCampaignSpendCents: 812487, includesVat: true
  }],
  ['37bb31bd25198ab9667fbab4a9be10ed88664dab986937969791d3b8e4199da0', {
    sponsorName: 'Keski-Uudenmaan aluevaltuustoryhmä', campaignName: 'Joulumainos', purpose: 'Aluevaltuustoryhmän toiminnan tiedottaminen',
    startDate: '2026-12-03', endDate: '2026-12-23', adSpendCents: 655200, totalCampaignSpendCents: 655200, includesVat: false
  }],
  ['dc17248618cf18402b81a5db2d5480bf76e65f9f7c076cd6954418cd1126d4c7', {
    sponsorName: uusimaa, businessId: '2613048-7', campaignName: 'Eduskuntavaalit 2027',
    purpose: 'Yleismainonta Perussuomalaisista naisehdokkaista eduskuntavaaleja varten', electionOrProcess: 'Eduskuntavaalit 2027',
    startDate: '2026-11-16', endDate: '2026-12-09', adSpendCents: 1179449, totalCampaignSpendCents: 1179449, includesVat: true
  }],
  ['e6a178f6e3d684f38147bf85e070e902c59f61015d8d64896ba36aa9d2980611', {
    sponsorName: 'EPP-ryhmä Euroopan parlamentissa', advertiserName: 'MEP Aura Salla', campaignName: 'Parlamentin vaalikauden tavoitteet ja MEP Sallan podcastin mainostus',
    startDate: '2025-12-01', endDate: '2025-12-31', adSpendCents: 670000, includesVat: false, channels: ['radio', 'audio']
  }],
  ['c6eccec6fab808edf60d638677a52ea847031fb77cfc515403f2b0031f59942f', {
    sponsorName: keskiUusimaa, payerName: keskiUusimaa, campaignName: 'Aluevaltuustoryhmän joulumainos', purpose: 'Aluevaltuustoryhmän toiminta',
    startDate: '2025-12-10', endDate: '2025-12-24', adSpendCents: 640779, totalCampaignSpendCents: 640779, includesVat: true
  }]
]);

function dateSpan(value, sectionYear) {
  const match = /(?:kampanja-aika\s+)?(\d{1,2})\.(?:(\d{1,2})\.(\d{4})?)?\s*[-–—]\s*(\d{1,2})\.(\d{1,2})\.?(\d{4})?/iu.exec(value);
  if (!match) throw new Error('Bauer Media notice date range was not found');
  const [, fromDay, fromMonth, fromYear, toDay, toMonth, toYear] = match;
  const endYear = Number(toYear || sectionYear);
  const startYear = Number(fromYear) || (fromMonth && Number(fromMonth) > Number(toMonth) ? endYear - 1 : endYear);
  const startDate = dateFinnish(`${fromDay}.${fromMonth || toMonth}.${startYear}`);
  const endDate = dateFinnish(`${toDay}.${toMonth}.${endYear}`);
  if (!startDate || !endDate || endDate < startDate) throw new Error('Invalid Bauer Media campaign dates');
  return { startDate, endDate };
}

function validNoticeUrl(href) {
  const url = new URL(htmlText(href), source.url);
  const bauerFile = url.origin === 'https://purkki.bauermedia.fi' && url.pathname === '/wl/' && /^[a-z\d]+$/iu.test(url.searchParams.get('id') || '');
  const bauerMedia = url.origin === new URL(source.url).origin && /^\/media\/[\w.-]+\.(?:png|jpe?g|pdf)$/iu.test(url.pathname);
  if ((bauerFile || bauerMedia) && !url.username && !url.password) return url.href;
  throw new Error('Bauer Media registry has an unexpected notice URL');
}

function parseIndex(html) {
  const article = /<section\b[^>]*\bblock-single-article\b[^>]*>([\s\S]*?)<\/section>/iu.exec(html)?.[1];
  if (!article || !htmlText(article).includes('avoimuusilmoituksen klikkaamalla mainostajan nimeä')) {
    throw new Error('Bauer Media notice list was not found');
  }
  const matches = [...article.matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>|<h4\b[^>]*>([\s\S]*?)<\/h4>\s*<p\b[^>]*>([\s\S]*?)<\/p>/giu)];
  const rows = [];
  let year;
  for (const [, heading, notice, period] of matches) {
    if (heading) {
      year = htmlText(heading);
      if (!/^20\d{2}$/u.test(year)) throw new Error('Bauer Media registry has an unexpected year heading');
      continue;
    }
    const href = /<a\b[^>]*\bhref\s*=\s*["']([^"']+)["']/iu.exec(notice)?.[1];
    const name = htmlText(notice);
    if (!href || !name || !year) throw new Error('Incomplete Bauer Media notice');
    rows.push({ url: validNoticeUrl(href), name, ...dateSpan(htmlText(period), year) });
  }
  if (!rows.length) throw new Error('Bauer Media registry contains no readable notice rows');
  return rows;
}

export const bauerAudioAdapter = {
  source,
  async fetchNotices(readPage) {
    const index = parseIndex(await readPage(source.url));
    const reviewed = new Set();
    const rows = [];
    const issues = [];
    for (const { url, name, startDate, endDate } of index) {
      if (url === confirmedRegistryNotice.url && name === keskiUusimaa
        && startDate === confirmedRegistryNotice.startDate && endDate === confirmedRegistryNotice.endDate) {
        // The confirmed registry entry links to the separate 2025 disclosure image.
        rows.push({ url, fields: {
          sponsorName: name, sponsorDisclosed: false, advertiserName: name, startDate, endDate,
          fundingType: null, fundingOrigin: null,
          mediaContext: 'Kampanja-aika on Bauer Median rekisteristä. Linkitetyssä kuvassa kampanjavuosi on 2025.'
        } });
        continue;
      }
      try {
        const download = new URL(url);
        if (download.hostname === 'purkki.bauermedia.fi') {
          download.searchParams.set('mode', 'list');
          download.searchParams.set('download', '1');
        }
        const bytes = await readPage(download.href, { format: 'image' });
        const checksum = createHash('sha256').update(bytes).digest('hex');
        const fields = reviewedImages.get(checksum);
        if (!fields) throw new Error('notice image needs review');
        if (fields.startDate !== startDate || fields.endDate !== endDate) throw new Error('the index dates differ from the linked image');
        if (reviewed.has(checksum)) continue;
        reviewed.add(checksum);
        rows.push({ url, checksum, fields });
      } catch (error) {
        issues.push(`${url}: ${error.message}`);
      }
    }
    if (!rows.length) throw new Error(`Bauer Media disclosures could not be verified: ${issues.join('; ')}`);
    return issues.length ? { rows, warning: issues.join('; ') } : rows;
  },
  parseNotice({ url, fields }) {
    return {
      id: noticeId(source.slug, url), publisherSlug: source.slug, noticeUrl: url,
      advertiserName: null, payerName: null, controllingEntity: null, businessId: null,
      publisherSpendCents: null, adSpendCents: null, totalCampaignSpendCents: null, fundingType: 'public', fundingOrigin: 'EU',
      channels: ['radio'], mediaBrands: [], purpose: null, electionOrProcess: null, ...fields
    };
  }
};
