import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { cleanText, expires2023, helsinkiDate } from '../../campaign-finance-data.js';
import { diffRecords } from '../lib/snapshot.mjs';
import { normalizeBusinessId } from '../lib/normalize.mjs';

// VTV, K 20/2023 vp, p. 18. Only the original receipt date is comparable.
const campaignDeadline = '2023-06-05';
const validDay = value => /^\d{4}-\d{2}-\d{2}$/u.test(value) &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
const amount = cents => Number.isSafeInteger(cents) ? cents / 100 : null;
const list = values => [...new Set(values.map(cleanText))].sort().join(', ');
const record = (id, name, entity, reference, fields) => ({
  id: String(id ?? ''), entity_name: cleanText(name), entity_id: String(entity || ''), reference,
  fields: Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined))
});

export function watchSources(influence, finance, today) {
  const sources = {};
  const add = (key, source, rows, observed, status, verifiedEmpty = false) => {
    // Missing files, retained fallbacks and outages never constitute removals.
    if ((rows?.length || verifiedEmpty) && status !== 'unavailable') {
      sources[key] = { source, rows, observed, retained: status === 'retained' || status === 'pending' };
    }
  };
  const civicDate = influence.metadata.generatedAt;
  add('lobbying', 'avoimuusrekisteri', influence.lobbying.map(row =>
    record(row.id, row.actor, normalizeBusinessId(row.companyId) || row.companyId, row.diaryNumber, {
      actor: row.actor, topic: row.topic, customer: row.customer, methods: list(row.methods),
      otherMethod: row.otherMethod, targets: list(row.targetIds), reported: row.reported,
      periodStart: row.period.start, periodEnd: row.period.end, activityType: row.activityType
    })), civicDate);
  add('interests', 'sidonnaisuudet', influence.interests.map(row =>
    record(row.id, row.mpName, row.mpId, String(row.year), {
      category: row.category, categorySv: row.categorySv, declared: row.declared,
      description: row.description, descriptionSv: row.descriptionSv
    })), civicDate);

  if (today < expires2023) {
    const source = finance.sources?.candidates;
    // Track filing totals and organisation amounts. Never archive individual
    // donors' names or form synthetic IDs from personal details.
    const donations = new Map();
    for (const row of finance.contributions || []) {
      const id = normalizeBusinessId(row.id);
      if (!id || row.donorType === 'individual' || row.transferred || !Number.isSafeInteger(row.amount)) continue;
      if (!donations.has(row.candidateKey)) donations.set(row.candidateKey, {});
      const totals = donations.get(row.candidateKey);
      totals[id] = (totals[id] || 0) + row.amount;
    }
    const euros = entries => Object.fromEntries(Object.entries(entries || {}).map(([key, value]) => [key, amount(value)]));
    add('campaign', 'vaalirahoitus', (finance.candidates || []).map(row =>
      record(row.key, row.name, row.mpId || row.key, '2023 · ' + row.key, {
        filed: row.filed, amended: row.amended, funding: amount(row.funding), expenses: amount(row.expenses),
        ...euros(row.fundingSources), ...euros(donations.get(row.key))
      })), source?.updatedAt || finance.generatedAt, source?.state);
  }
  for (const [key, data, status] of [
    ['receipts', finance.receipts, finance.sources?.recentAnnual || finance.sources?.annual],
    ['loans', finance.partyLoans, finance.sources?.loans]
  ]) {
    const rows = (data || []).filter(row => row.year === 2025 || row.year === 2026).map(row =>
      record(`${row.year}/${row.id || cleanText(row.recipient)}`, row.recipient, row.id, String(row.year), {
        recipient: row.recipient, [key]: amount(row.amount), count: row.count,
        ...(row.byDonorType && {
          organization: amount(row.byDonorType.organization?.amount ?? 0),
          individual: amount(row.byDonorType.individual?.amount ?? 0)
        })
      }));
    const years = key === 'loans' ? finance.loanYears : finance.years;
    const complete = [2025, 2026].every(year => year > Number(today.slice(0, 4)) || years?.includes(year));
    if (!complete) continue;
    add(key, 'puoluerahoitus', rows, status?.updatedAt || finance.generatedAt, status?.state,
      key === 'loans' && status?.state === 'current' && Array.isArray(data));
  }
  return sources;
}

function isLate(row) {
  return validDay(row?.fields.filed) && row.fields.filed > campaignDeadline;
}

const summary = {
  ADDED: 'Uusi merkintä aineistossa', MODIFIED: 'Merkinnän tiedot muuttuivat',
  REMOVED: 'Merkintää ei enää löydy aineistosta', LATE_FILING: 'Saapumispäivä määräajan jälkeen'
};

export function compareWatchdog(previous, sources, now) {
  const today = helsinkiDate(now);
  const snapshots = { ...previous?.snapshots };
  const events = (previous?.events || []).filter(event => today < expires2023 || event.source !== 'vaalirahoitus');
  if (today >= expires2023) delete snapshots.campaign;
  const added = [];
  for (const [key, { source, rows, observed, retained }] of Object.entries(sources)) {
    const prior = snapshots[key];
    if (key === 'campaign' && today >= expires2023) continue;
    if (prior && (retained || Date.parse(observed) < Date.parse(prior.observed))) continue;
    // Matching metadata can change when a directory is refreshed. Diff only
    // the published fields, keyed by source record, in a deterministic order.
    // Older finance exports carried only the total. The first itemised
    // snapshot establishes a baseline for both categories.
    const breakdown = key === 'receipts' && prior?.rows.some(row => 'organization' in row.fields)
      && rows.some(row => 'organization' in row.fields);
    // Older interest snapshots omitted the Swedish category and filing flag.
    // Baseline new columns once to avoid publishing a mass edit on upgrade.
    const extended = key === 'interests' && prior?.rows.some(row => 'declared' in row.fields || 'categorySv' in row.fields);
    const compact = rows => rows.map(({ id, fields, entity_id }) => {
      if (key === 'lobbying') return { id, ...fields, companyId: entity_id || '' };
      if (key === 'interests' && !extended) {
        const { declared, categorySv, ...original } = fields;
        return { id, ...original };
      }
      if (key !== 'receipts' || breakdown) return { id, ...fields };
      const { organization, individual, ...totals } = fields;
      return { id, ...totals };
    });
    const before = new Map(prior?.rows.map(row => [row.id, row]));
    const after = new Map(rows.map(row => [row.id, row]));
    for (const diff of diffRecords(compact(prior?.rows || []), compact(rows))) {
      const row = after.get(diff.id) || before.get(diff.id);
      const emit = (event_type, changes) => added.push({
        id: `${key}/${diff.id}/${now.toISOString()}/${event_type}/${events.length + added.length}`,
        detected_at: now.toISOString(), source, event_type, record_id: diff.id, dataset: key,
        entity_name: row.entity_name, entity_id: row.entity_id, reference: row.reference,
        summary: summary[event_type], changes
      });
      if (prior) {
        const changes = diff.changes.map(({ field, before, after }) => ({ field: field.slice(1), before, after }));
        emit(diff.event_type, changes);
      }
      if (key === 'campaign' && isLate(after.get(diff.id)) && !isLate(before.get(diff.id))) {
        emit('LATE_FILING', [{ field: 'deadline', before: campaignDeadline, after: row.fields.filed }]);
      }
    }
    snapshots[key] = { observed, rows };
  }
  return { version: 1, started: previous?.started || today, snapshots, events: [...events, ...added] };
}

// Recover from cache eviction using the last successfully deployed public
// files. Refuse to replace an existing feed with a partially fetched history.
export async function publishedCheckpoint(url, today, fetchImpl = fetch) {
  const get = async (relative, initial = false) => {
    const response = await fetchImpl(new URL(relative, url), { cache: 'no-store', signal: AbortSignal.timeout(30000) });
    if (initial && response.status === 404) return null;
    if (!response.ok) throw new Error('Cannot recover watchdog history: HTTP ' + response.status);
    return response.json();
  };
  const index = await get('', true);
  if (!index) return null;
  if (index.version !== 1 || !Array.isArray(index.months)) throw new Error('Invalid published watchdog index');
  const [influence, finance] = await Promise.all([get('../influence.json'), get('../campaign-finance.json')]);
  const events = [];
  for (const { month, count } of [...index.months].reverse()) {
    if (!/^\d{4}-\d{2}$/u.test(month)) throw new Error('Invalid watchdog month');
    const file = await get('changelog_' + month + '.json');
    if (file.month !== month || file.events.length !== count) throw new Error('Incomplete watchdog month ' + month);
    events.push(...file.events.reverse());
  }
  return { version: 1, started: index.started, snapshots: watchSources(influence, finance, today), events };
}

// The private baseline and append-only history are one atomic checkpoint.
// Only the derived monthly files below can reach the static site.
export async function updateWatchdog(root, finance, now = new Date(), publishedInfluence) {
  const directory = join(root, 'etl', 'cache', 'watchdog');
  const file = join(directory, 'state.json');
  const previous = await readFile(file, 'utf8').then(JSON.parse).catch(error => {
    if (error.code === 'ENOENT') return process.env.PUBLISHED_WATCHDOG_URL
      ? publishedCheckpoint(process.env.PUBLISHED_WATCHDOG_URL, helsinkiDate(now)) : null;
    throw error;
  });
  if (previous && previous.version !== 1) throw new Error('Unsupported watchdog checkpoint format');
  const influence = publishedInfluence ?? JSON.parse(await readFile(join(root, 'data', 'influence.json'), 'utf8'));
  const state = compareWatchdog(previous, watchSources(influence, finance, helsinkiDate(now)), now);
  const pending = file + '.' + randomUUID() + '.tmp';
  await mkdir(directory, { recursive: true });
  try {
    await writeFile(pending, JSON.stringify(state));
    await rename(pending, file);
  } finally {
    await rm(pending, { force: true });
  }
  return state;
}

export function watchdogPages(state, today = helsinkiDate(), policy) {
  const pages = new Map(), months = new Map();
  for (const event of [...state.events].reverse()) {
    if (policy?.suppress[event.dataset]?.includes(event.record_id)) continue;
    if (today >= expires2023 && event.source === 'vaalirahoitus') continue;
    const month = helsinkiDate(new Date(event.detected_at)).slice(0, 7);
    if (!months.has(month)) months.set(month, []);
    months.get(month).push(event);
  }
  for (const [month, events] of months) {
    pages.set(`data/diffs/changelog_${month}.json`, JSON.stringify({ month, events }));
  }
  const coverage = Object.entries(state.snapshots)
    .filter(([key]) => key !== 'campaign' || today < expires2023)
    .map(([key, { rows, observed }]) => ({ key, count: rows.length, observed }));
  pages.set('data/diffs/changelog_latest.json', JSON.stringify({
    version: 1, started: state.started, coverage,
    months: [...months].map(([month, events]) => ({ month, count: events.length })),
    events: months.values().next().value || []
  }));
  return pages;
}
