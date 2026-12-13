import { createHash } from 'node:crypto';

export const clean = value => String(value ?? '').normalize('NFC').replace(/\s+/gu, ' ').trim();
export const key = value => clean(value).toLocaleLowerCase('fi');
export const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
export const noticeId = (slug, ...parts) => `${slug}-${hash(parts.map(key)).slice(0, 24)}`;

const namedEntities = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', euro: '€', ndash: '–', mdash: '—',
  auml: 'ä', ouml: 'ö', aring: 'å', Auml: 'Ä', Ouml: 'Ö', Aring: 'Å', eacute: 'é', Eacute: 'É',
  sect: '§', rsquo: '’', ldquo: '“', rdquo: '”'
};

export function decodeHtml(text) {
  return String(text ?? '').replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/giu, (entity, value) => {
    if (!value.startsWith('#')) return Object.hasOwn(namedEntities, value) ? namedEntities[value] : entity;
    const hex = value[1].toLowerCase() === 'x';
    const point = Number.parseInt(value.slice(hex ? 2 : 1), hex ? 16 : 10);
    return point <= 0x10ffff ? String.fromCodePoint(point) : entity;
  });
}

export function htmlText(html) {
  const text = String(html ?? '').replace(/<!--[\s\S]*?-->/gu, '').replace(/<br\b[^>]*>/giu, ' ').replace(/<[^>]+>/gu, '');
  return clean(decodeHtml(text));
}

export function disclosed(value) {
  const text = clean(value);
  return ['', '-', '–', '—', 'ei käytä', 'ei mihinkään', 'ei ole', 'ei tiedossa', 'ei sovellu', 'ei ilmoitettu'].includes(key(text)) ? null : text;
}

export function isoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/u.test(value || '')) return null;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value ? value : null;
}

export function dateFinnish(value) {
  const parts = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/u.exec(clean(value));
  if (!parts) return null;
  const [, day, month, year] = parts;
  return isoDate(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`);
}

export function dateRangeFinnish(value) {
  const [first, last] = clean(value).split(/\s*[-–—]\s*/u);
  if (!last) {
    const date = dateFinnish(first);
    return { startDate: date, endDate: date };
  }
  const endDate = dateFinnish(last);
  if (!endDate) return { startDate: null, endDate: null };
  const [year, month] = endDate.split('-');
  const short = /^(\d{1,2})\.(?:(\d{1,2})\.)?$/u.exec(first);
  const startDate = dateFinnish(short ? `${short[1]}.${short[2] || month}.${year}` : first);
  return startDate > endDate ? { startDate: null, endDate: null } : { startDate, endDate };
}

export function euroCents(value) {
  const amount = clean(value).replace(/\s*(?:€|eur)$/iu, '').trim();
  const match = /^(\d+|\d{1,3}(?:[ .]\d{3})+)(?:,(\d{1,2}))?$/u.exec(amount);
  if (!match) return null;
  const cents = Number(match[1].replace(/[ .]/gu, '')) * 100 + Number((match[2] || '').padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function fundingType(value) {
  const publicFunding = /\bjulki(?:nen|sta)\b/u.test(key(value));
  const privateFunding = /\byksityi(?:nen|stä)\b/u.test(key(value));
  if ((publicFunding && privateFunding) || key(value) === 'molemmat') return 'mixed';
  return publicFunding ? 'public' : privateFunding ? 'private' : null;
}

export function fundingOrigin(value) {
  const inside = /\b(?:sisäpuolelta|sisältä)\b/u.test(key(value));
  const outside = /\bulkopuolelta\b/u.test(key(value));
  if ((inside && outside) || key(value) === 'molemmat') return 'mixed';
  return inside ? 'EU' : outside ? 'non-EU' : null;
}

export function httpUrl(value, base) {
  if (!value) return null;
  try {
    const url = new URL(value, base);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

export function noticeRecord(source, noticeUrl, id, sponsorName, fields) {
  if (!sponsorName) throw new Error(`${source.name}: a notice is missing the disclosed actor`);
  return {
    id: noticeId(source.slug, id), publisherSlug: source.slug, noticeUrl, sponsorName,
    advertiserName: null, payerName: null, controllingEntity: null, businessId: null,
    publisherSpendCents: null, adSpendCents: null, totalCampaignSpendCents: null,
    fundingType: null, fundingOrigin: null, channels: [], mediaBrands: [],
    purpose: null, electionOrProcess: null, startDate: null, endDate: null,
    ...fields
  };
}
