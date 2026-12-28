import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { compareWatchdog, publishedCheckpoint, updateWatchdog, watchdogPages, watchSources } from '../etl/pipelines/watchdog.mjs';
import { eventCard, filterEvents } from '../watchdog-app.js';

const now = new Date('2026-12-01T10:00:00Z');
const observed = now.toISOString();
const watch = (influence, finance) => watchSources(influence, finance, '2026-12-01');
const roundTrip = data => JSON.parse(JSON.stringify(data));
const initial = () => ({
  influence: {
    metadata: { generatedAt: observed },
    lobbying: [{ id: 'a', actor: 'Ry', topic: 'Koulu', targetIds: [1, 2], methods: ['phone', 'mail'],
      period: { start: '2026-01-01', end: '2026-06-30' }, diaryNumber: 'REO-1' }],
    interests: ['a', 'b'].map(id => ({ id, year: 2026, mpId: '611', mpName: 'Åke', description: 'Ry jäsen' }))
  },
  finance: {
    generatedAt: observed, years: [2026, 2025], loanYears: [2026, 2025],
    candidates: [
      { key: '011234', name: 'A', filed: '2023-06-05', amended: '2023-06-07' },
      { key: '011235', name: 'B', filed: '2023-06-06' }
    ],
    contributions: [{ candidateKey: '011234', name: 'Private donor', amount: 10000 }],
    receipts: [{ year: 2026, recipient: 'Ry', id: '1234567-8', amount: 1200, count: 1 }],
    partyLoans: [{ year: 2025, recipient: 'Ry', id: '1234567-8', amount: 5500, count: 2 }],
    sources: { annual: { state: 'retained' }, recentAnnual: { state: 'current' }, loans: { state: 'current' } }
  }
});

test('baseline emits only verified late receipts and ignores formatting, ordering and MP directory updates', () => {
  const { influence, finance } = initial();
  const baseline = roundTrip(compareWatchdog(null, watch(influence, finance), now));
  assert.deepEqual(baseline.events.map(e => [e.event_type, e.record_id]), [['LATE_FILING', '011235']]);
  assert.doesNotMatch(JSON.stringify(baseline), /Private donor/u);
  influence.lobbying[0].targetIds.reverse();
  influence.lobbying[0].methods.reverse();
  influence.interests.reverse()[0].description = ' Ry   jäsen\n';
  finance.candidates[0].mpId = '123';
  const next = compareWatchdog(baseline, watch(influence, finance), now);
  assert.deepEqual(next.events, baseline.events);
  assert.match(eventCard(next.events[0]), /01\/1235\/vaalirahoitusilmoitus/u);
});

test('company IDs, declarations and Swedish categories are compared without a migration event', () => {
  const { influence, finance } = initial();
  influence.lobbying[0].companyId = '0112038-9';
  const old = compareWatchdog(null,watch(influence,finance),now);
  Object.assign(influence.interests[0],{categorySv:'Uppdrag',declared:true});
  const upgraded = compareWatchdog(old,watch(influence,finance),now);
  assert.deepEqual(upgraded.events,old.events);
  influence.lobbying[0].companyId = '1234567-8';
  Object.assign(influence.interests[0],{categorySv:'Inkomster',declared:false});
  finance.contributions.push({id:'0112038-9',amount:10000,candidateKey:'011234',donorType:'organization'});
  const state = compareWatchdog(upgraded,watch(influence,finance),now);
  assert.deepEqual(state.events.slice(1).map(e=>e.changes.map(c=>c.field)),[['companyId'],['categorySv','declared'],['0112038-9']]);
  assert.equal(filterEvents(state.events,{query:'0112038-9'},'2026-12-01').length,2);
  assert.deepEqual(compareWatchdog(roundTrip(state),watch(influence,finance),now).events,state.events);
});

test('edits, disappearances, new records and corrections have source-scoped stable IDs', () => {
  const { influence, finance } = initial();
  const baseline = compareWatchdog(null, watch(influence, finance), now);
  influence.interests[1].id = 'c';
  influence.interests[0].description = '<img>';
  finance.receipts[0].amount = 1234;
  finance.candidates[0].filed = '2023-06-09';
  const state = compareWatchdog(baseline, watch(influence, finance), now);
  assert.deepEqual(state.events.slice(1).map(e => e.event_type),
    ['MODIFIED', 'REMOVED', 'ADDED', 'MODIFIED', 'LATE_FILING', 'MODIFIED']);
  assert.deepEqual(state.events.at(-1).changes, [{ field: 'receipts', before: 12, after: 12.34 }]);
  assert.match(eventCard(state.events.at(-1)), /parties\?year=2026&amp;recipient=1234567-8/u);
  const filtered = filterEvents(state.events, { source: 'sidonnaisuudet', type: 'MODIFIED', query: 'åke' }, '2026-12-01');
  assert.equal(filtered.length, 1);
  assert.match(eventCard(filtered[0]), /<del>.*Ry jäsen.*<ins>.*&lt;img&gt;/su);
  assert.deepEqual(compareWatchdog(roundTrip(state), watch(influence, finance), now).events, state.events);
});

test('outages, partial downloads and older snapshots cannot create removals, but verified empty loans can', () => {
  const { influence, finance } = initial();
  const baseline = compareWatchdog(null, watch(influence, finance), now);
  influence.interests = [];
  influence.metadata.generatedAt = '2026-10-01';
  influence.lobbying[0].topic = 'Older';
  finance.sources.recentAnnual.state = 'retained';
  finance.receipts[0].count++;
  finance.candidates = [];
  finance.partyLoans = [];
  finance.loanYears = [2026];
  const next = compareWatchdog(baseline, watch(influence, finance), now);
  assert.deepEqual(next, baseline);
  finance.loanYears.push(2025);
  const event = compareWatchdog(next, watch(influence, finance), now).events.at(-1);
  assert.deepEqual([event.dataset, event.event_type], ['loans', 'REMOVED']);
});

test('party support reallocations are visible even when the recipient total stays the same', () => {
  const { influence, finance } = initial();
  const prior = compareWatchdog(null, watch(influence, finance), now);
  finance.receipts[0].byDonorType = { organization: { amount: 1200 } };
  const grouped = compareWatchdog(prior, watch(influence, finance), now);
  assert.deepEqual(grouped.events, prior.events);
  finance.receipts[0].byDonorType = { organization: { amount: 800 }, individual: { amount: 400 } };
  const edited = compareWatchdog(grouped, watch(influence, finance), now);
  assert.deepEqual(edited.events.at(-1).changes, [
    { field: 'individual', before: 0, after: 4 },
    { field: 'organization', before: 12, after: 8 }
  ]);
});

test('Helsinki month archives can restore a lost checkpoint and omit expired disclosure data', async () => {
  const { influence, finance } = initial();
  const prior = compareWatchdog(null, watch(influence, finance), now);
  influence.interests[0].description = 'Edited';
  const state = compareWatchdog(prior, watch(influence, finance), new Date('2026-12-31T22:30:00Z'));
  const pages = watchdogPages(state, '2027-01-01');
  const url = 'https://example.test/data/diffs/changelog_latest.json';
  const index = JSON.parse(pages.get('data/diffs/changelog_latest.json'));
  assert.deepEqual(index.months.map(m => m.month), ['2027-01', '2026-12']);
  assert.equal(index.events.length, 1);
  pages.set('data/influence.json', JSON.stringify(influence));
  pages.set('data/campaign-finance.json', JSON.stringify(finance));
  const get = async url => new Response(pages.get(url.pathname.slice(1)) || null,
    { status: pages.has(url.pathname.slice(1)) ? 200 : 404 });
  const recovered = await publishedCheckpoint(url, '2027-01-01', get);
  assert.deepEqual(recovered.events, state.events);
  pages.delete('data/diffs/changelog_2026-12.json');
  await assert.rejects(publishedCheckpoint(url, '2027-01-01', get), /HTTP 404/u);
  const expired = compareWatchdog(recovered, watch(influence, finance), new Date('2028-04-04T21:00:00Z'));
  assert.equal(expired.snapshots.campaign, undefined);
  assert.equal(expired.events.length, 1);
  assert.doesNotMatch([...watchdogPages(state, '2028-04-05').values()].join(''), /011235|vaalirahoitus/u);
});

test('repeated builds append a change once and persist the updated baseline', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'vahtikissa-watch-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const { influence, finance } = initial();
  await mkdir(join(folder, 'data'));
  const save = () => writeFile(join(folder, 'data', 'influence.json'), JSON.stringify(influence));
  await save();
  await updateWatchdog(folder, finance, now);
  influence.lobbying[0].topic = 'Edited';
  await save();
  await updateWatchdog(folder, finance, now);
  const latest = await updateWatchdog(folder, finance, now);
  assert.equal(latest.events.length, 2);
  const file = await readFile(join(folder, 'etl', 'cache', 'watchdog', 'state.json'), 'utf8');
  assert.deepEqual(JSON.parse(file), roundTrip(latest));
});
