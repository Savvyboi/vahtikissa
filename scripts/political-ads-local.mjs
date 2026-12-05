import { dateFinnish, dateRangeFinnish, disclosed, euroCents, fundingOrigin, fundingType, htmlText, httpUrl, noticeRecord } from './political-ads-normalize.mjs';

const localPaper = (slug, name, url) => ({ slug, name, url });
const rantasalmi = localPaper('rantasalmen_lehti', 'Rantasalmen Lehti', 'https://www.rantasalmenlehti.fi/avoimuusilmoitus/');
const lauttakyla = localPaper('lauttakyla', 'Lauttakylä-lehti', 'https://lauttakyla.fi/avoimuusilmoitus/');
const lauttasaari = localPaper('lauttasaari', 'Lauttasaari-lehti', 'https://www.lauttasaari.fi/avoimuusilmoitukset/');
const medialiiga = localPaper('medialiiga', 'Medialiiga', 'https://medialiiga.fi/avoimuusilmoitukset-2/');

function priceAtPublisher(value) {
  return euroCents(value?.replace(/\s*(?:\+|sis\.)\s*alv\b.*$/iu, '').replace(/\s+euroa$/iu, ''));
}

function avoRows(html, url) {
  const registry = new URL(url);
  const rows = new Map();
  for (const [, href, label] of html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/giu)) {
    const link = httpUrl(href, url);
    if (link?.origin !== registry.origin || !/^\/avoimuusilmoitus\/avo-\d+\/?$/iu.test(link.pathname)) continue;
    const listedDate = /^(\d{1,2}\.\d{1,2}\.\d{4})\s+[–-]/u.exec(htmlText(label))?.[1];
    rows.set(link.href, dateFinnish(listedDate));
  }
  if (!rows.size && !/ei (?:julkaistuja|avoimia) (?:avoimuus)?ilmoituksia/iu.test(htmlText(html))) {
    throw new Error('Public notice links are missing from the newspaper register');
  }
  return rows;
}

function avoDetail(html) {
  const body = /<div\b[^>]*class="avo-data-container"[^>]*>([\s\S]*?)<\/div>/iu.exec(html)?.[1];
  if (!body) throw new Error('Newspaper notice layout has changed');
  const values = Object.fromEntries([...body.matchAll(/<p\b[^>]*>\s*<strong>([^]*?)<\/strong>\s*<br\s*\/?\s*>([^]*?)<\/p>/giu)]
    .map(([, heading, content]) => [htmlText(heading), htmlText(content)]));
  const related = /Vaalit, joihin mainonta liittyy:\s*<\/strong>\s*<\/p>\s*<ul>([^]*?)<\/ul>/iu.exec(body)?.[1];
  return {
    id: values['Ilmoituksen tunniste'], payer: values['Mainoksen maksaja'], amount: values['Mainoksen hinta'],
    dateRange: values['Mainonnan kesto'], topic: values['Mainoksen aihe'], election: related && htmlText(related)
  };
}

function avoAdapter(source) {
  return {
    source,
    async fetchNotices(readPage) {
      const links = avoRows(await readPage(source.url), source.url);
      const rows = [];
      for (const [noticeUrl, publishedDate] of links) rows.push({ noticeUrl, publishedDate, ...avoDetail(await readPage(noticeUrl)) });
      return rows;
    },
    parseNotice(row) {
      if (!/^AVO-\d+$/u.test(row.id || '') || !new URL(row.noticeUrl).pathname.toUpperCase().split('/').includes(row.id)) {
        throw new Error('Newspaper notice identifier does not match the detail link');
      }
      return noticeRecord(source, row.noticeUrl, row.id, disclosed(row.payer), {
        payerName: disclosed(row.payer), sponsorDisclosed: false, purpose: disclosed(row.topic), electionOrProcess: disclosed(row.election),
        publishedDate: row.publishedDate, publisherSpendCents: priceAtPublisher(row.amount), mediaBrands: [source.name],
        ...dateRangeFinnish(row.dateRange)
      });
    }
  };
}

function lauttasaariRows(html) {
  const blocks = html.split(/<div\s+class="transparency-notice"\s*>/iu).slice(1);
  if (!blocks.length && !/ei (?:julkaistuja|avoimia) (?:avoimuus)?ilmoituksia/iu.test(htmlText(html))) {
    throw new Error('Lauttasaari-lehti notice layout has changed');
  }
  return blocks.map(block => {
    const selected = /<div class="(name|topic|financier|authority|fund_amount|starttime|endtime|published) row">\s*<div class="col-m-6">[^]*?<\/div>\s*<div class="col-m-18">([^]*?)<\/div>/giu;
    return Object.fromEntries([...block.matchAll(selected)].map(([, name, value]) => [name, htmlText(value)]));
  });
}

const lauttasaariAdapter = {
  source: lauttasaari,
  async fetchNotices(readPage) { return lauttasaariRows(await readPage(lauttasaari.url)); },
  parseNotice(row) {
    const id = [row.financier, row.name, row.topic, row.starttime, row.endtime].join('|');
    return noticeRecord(lauttasaari, lauttasaari.url, id, disclosed(row.financier), {
      advertiserName: disclosed(row.name), controllingEntity: disclosed(row.authority), purpose: disclosed(row.topic),
      adSpendCents: priceAtPublisher(row.fund_amount), fundingOrigin: fundingOrigin(row.fund_amount), mediaBrands: [lauttasaari.name],
      startDate: dateFinnish(row.starttime), endDate: dateFinnish(row.endtime), publishedDate: dateFinnish(row.published)
    });
  }
};

function mediaRows(html) {
  const blocks = html.split(/<div class="uabb-adv-accordion-item"[^>]*>/iu).slice(1);
  const rows = [];
  for (const block of blocks) {
    const tables = [...block.matchAll(/<table\b[^>]*>([^]*?)<\/table>/giu)].map(([, value]) => Object.fromEntries(
      [...value.matchAll(/<tr\b[^>]*>\s*<td\b[^>]*>([^]*?)<\/td>\s*<td\b[^>]*>([^]*?)<\/td>\s*<\/tr>/giu)]
        .map(([, name, value]) => [htmlText(name), htmlText(value)])
    ));
    if (tables.length !== 4 || !tables[0].Nimi || !tables[2]['Kampanjan nimi']) continue;
    const [sponsor, payer, campaign, funding] = tables;
    rows.push({
      sponsor: sponsor.Nimi, sponsorType: sponsor.Tyyppi, payer: payer.Nimi, payerType: payer.Tyyppi,
      name: campaign['Kampanjan nimi'], purpose: campaign.Tarkoitus, election: campaign.Liittyy, dates: campaign.Aikaväli,
      adSpend: funding['Mainontaan käytetty summa'], campaignSpend: funding['Kampanjan kokonaissumma'],
      fundingType: funding['Rahoituksen tyyppi'], fundingOrigin: funding['Rahoituksen lähde']
    });
  }
  if (!rows.length) throw new Error('Medialiiga notice layout has changed');
  return rows;
}

function reportedActor(value) {
  if (/^(?:ehdokas|poliitikko)$/iu.test(value || '')) return 'politician';
  if (/^(?:puolue|puoluejärjestö)$/iu.test(value || '')) return 'party';
  return null;
}

const medialiigaAdapter = {
  source: medialiiga,
  async fetchNotices(readPage) { return mediaRows(await readPage(medialiiga.url)); },
  parseNotice(row) {
    return noticeRecord(medialiiga, medialiiga.url, `${row.sponsor}|${row.name}|${row.dates}`, disclosed(row.sponsor), {
      payerName: disclosed(row.payer), reportedSponsorType: reportedActor(row.sponsorType), reportedPayerType: reportedActor(row.payerType),
      purpose: disclosed(row.purpose) || disclosed(row.name), electionOrProcess: disclosed(row.election),
      adSpendCents: euroCents(row.adSpend), totalCampaignSpendCents: euroCents(row.campaignSpend),
      fundingType: fundingType(row.fundingType), fundingOrigin: fundingOrigin(row.fundingOrigin),
      channels: ['dooh'], ...dateRangeFinnish(row.dates)
    });
  }
};

export const localAdapters = [avoAdapter(rantasalmi), avoAdapter(lauttakyla), lauttasaariAdapter, medialiigaAdapter];
