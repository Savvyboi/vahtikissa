import { escapeHTML as e } from './app-utils.js';

const localized = (lang, fi, sv, en) => lang === 'sv' ? sv : lang === 'en' ? en : fi;

export function correctionLink(lang, page, record) {
  const params = new URLSearchParams({ page, record });
  const label = localized(lang, 'Ilmoita virheestä', 'Rapportera ett fel', 'Report an error');
  return `<a class="correction-link" href="/?lang=${lang}#/about?${e(params)}">${label}</a>`;
}

export function snapshotTime(lang, metadata, fallback) {
  if (!metadata?.last_fetched_at && !metadata?.generatedAt) metadata = fallback;
  const stamp = metadata?.last_fetched_at || metadata?.generatedAt;
  if (!stamp || !Number.isFinite(Date.parse(stamp))) return '';
  const label = metadata.last_fetched_at && metadata.fetch_scope !== 'snapshot'
    ? localized(lang, 'Haettu', 'Hämtat', 'Fetched')
    : localized(lang, 'Aineistoversio', 'Dataversion', 'Snapshot');
  return `${label} <time datetime="${e(stamp)}">${e(stamp)}</time>`;
}

export function recordNotice(lang, route, data, record) {
  const parliamentary = ['members', 'votes', 'legislation'].includes(route.page);
  const item = parliamentary && route.id ? data[route.page]?.find(row => row.id === route.id) : null;
  const stamp = parliamentary ? snapshotTime(lang, item, data.metadata) : '';
  const source = item?.resultUrl || item?.url || (item && route.page === 'members' && 'https://api.eduskunta.fi/api/v1/kansanedustajat/' + item.id);
  const label = localized(lang, 'Virallinen lähde', 'Officiell källa', 'Official source');
  const official = source ? `<a href="${e(source)}" target="_blank" rel="noreferrer">${label} ↗</a>` : '';
  return `<p class="record-notice" data-record-notice>${correctionLink(lang, location.href, record)} ${official} ${stamp}</p>`;
}

export function aiLabel(lang, record = {}) {
  const label = localized(lang, 'Tekoälyllä luotu tiivistelmä', 'AI-genererad sammanfattning', 'AI-generated summary');
  const reviewed = record.human_reviewed === true && typeof record.reviewer === 'string'
    && record.reviewer.trim() && Number.isFinite(Date.parse(record.reviewed_at));
  const review = reviewed
    ? ` · ${localized(lang, 'Tarkistanut', 'Granskad av', 'Reviewed by')} ${e(record.reviewer)} · <time datetime="${e(record.reviewed_at)}">${e(record.reviewed_at)}</time>`
    : '';
  return `<span class="ai-label" data-ai-generated="true" data-human-reviewed="${Boolean(reviewed)}">${label}${review}</span>`;
}
