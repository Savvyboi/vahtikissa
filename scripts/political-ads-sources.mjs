import { dateFinnish, disclosed, euroCents, fundingOrigin, fundingType, hash, htmlText, key, noticeId } from './political-ads-normalize.mjs';
import { hillaAdapter } from './political-ads-hilla.mjs';
import { sanomaAdapter } from './political-ads-sanoma.mjs';
import { mtvAdapter } from './political-ads-mtv.mjs';
import { radioMediaAdapter } from './political-ads-radio.mjs';
import { bauerAudioAdapter } from './political-ads-bauer.mjs';
import { pirmediatAdapter } from './political-ads-pirmediat.mjs';
import { euRepositoryAdapter } from './political-ads-eu.mjs';
import { localAdapters } from './political-ads-local.mjs';

export const reviewedSources = [
  { slug: 'meks', name: 'Meks', url: 'https://meks.fi/poliittinen-mainonta/' },
  { slug: 'kaleva', name: 'Kaleva Media', url: null },
  { slug: 'ooh_networks', name: 'JCDecaux, Bauer Media Outdoor, Outshine', url: null },
  { slug: 'local_print', name: 'Paikallislehdet', url: null }
];

const alma = { slug: 'alma', name: 'Alma Media', url: 'https://www.almamedia.fi/poliittisen-mainonnan-avoimuusrekisteri/' };
const fields = {
  media: 'media',
  start: 'mainonnan alkamispäivä',
  end: 'mainonnan päättymispäivä',
  advertiser: 'yritys',
  purpose: 'poliittisen mainonnan tarkoitus',
  process: 'vaalit, kansanäänestys tai lainsäädäntö -tai sääntelyprosessi, johon mainos liittyy',
  sponsor: 'rahoittaja (organisaatio tai henkilö)',
  fundingType: 'rahoituksen tyyppi',
  fundingOrigin: 'rahoituksen lähde',
  campaignSpend: 'kampanjaan käytetty kokonaissumma (€)',
  publisherSpend: 'alma median mainokseen käytetty summa (€)',
  controllingEntity: 'määräysvaltaa käyttävä taho'
};
function date(value) {
  if (!disclosed(value)) return null;
  const parsed = dateFinnish(value);
  if (!parsed) throw new Error(`Invalid Alma date: ${value}`);
  return parsed;
}

function cents(value) {
  if (!disclosed(value) || key(value) === 'kokonaissumma ei tiedossa.') return null;
  const minor = euroCents(value);
  if (minor === null) throw new Error(`Unexpected Alma amount: ${value}`);
  return minor;
}

function tableRows(table) {
  return Array.from(table.matchAll(/<tr\b[^>]*>([^]*?)<\/tr\s*>/giu), ([html, body]) => ({
    html,
    cells: Array.from(body.matchAll(/<t[dh]\b[^>]*>([^]*?)<\/t[dh]\s*>/giu), ([, cell]) => htmlText(cell))
  }));
}

function fetchAlmaRows(html) {
  const candidates = Array.from(html.matchAll(/<table\b[^>]*>([^]*?)<\/table\s*>/giu), ([, table]) => tableRows(table))
    .filter(([header]) => header?.cells.map(key).includes(fields.publisherSpend));
  if (candidates.length !== 1) throw new Error('Could not identify a unique Alma notice table');
  const [header, ...rows] = candidates[0];
  const headings = header.cells.map(key);
  const column = Object.fromEntries(Object.entries(fields).map(([field, label]) => [field, headings.indexOf(label)]));
  if (Object.entries(fields).some(([field, label]) => column[field] < 0 || column[field] !== headings.lastIndexOf(label))) {
    throw new Error('Alma notice table headings have changed');
  }
  if (!rows.length) throw new Error('Alma notice table has no data rows');
  return rows.map(({ html, cells }) => {
    if (cells.length !== headings.length) throw new Error('Alma notice table contains an incomplete row');
    return {
      fields: Object.fromEntries(Object.entries(column).map(([field, index]) => [field, cells[index]])),
      html
    };
  });
}

function parseAlmaRow({ fields: row }) {
  const sponsorName = disclosed(row.sponsor);
  if (!sponsorName) throw new Error('Alma notice is missing the disclosed sponsor');
  const startDate = date(row.start);
  const endDate = date(row.end);
  if (startDate && endDate && startDate > endDate) throw new Error('Alma notice dates are out of order');
  const id = noticeId(alma.slug, row.media, startDate, endDate, row.advertiser, sponsorName, row.purpose, row.process);
  return {
    id, publisherSlug: alma.slug, noticeUrl: alma.url, sponsorName,
    advertiserName: disclosed(row.advertiser), payerName: null, controllingEntity: disclosed(row.controllingEntity), businessId: null,
    publisherSpendCents: cents(row.publisherSpend), totalCampaignSpendCents: cents(row.campaignSpend),
    fundingType: fundingType(row.fundingType), fundingOrigin: fundingOrigin(row.fundingOrigin),
    channels: [], mediaBrands: disclosed(row.media) ? [row.media] : [],
    purpose: disclosed(row.purpose), electionOrProcess: disclosed(row.process), startDate, endDate
  };
}

export const adapters = [
  { source: alma, fetchNotices: async readPage => fetchAlmaRows(await readPage(alma.url)), parseNotice: parseAlmaRow },
  hillaAdapter, sanomaAdapter, mtvAdapter, radioMediaAdapter, bauerAudioAdapter, euRepositoryAdapter,
  ...localAdapters, pirmediatAdapter
];
export const sources = [...adapters.map(adapter => adapter.source), ...reviewedSources.map(source => ({ ...source, ingestion: 'manual' }))];

export const noticeContentHash = hash;
