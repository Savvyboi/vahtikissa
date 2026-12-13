import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { budgetLevel } from '../budget-utils.js';
import { indexJoulurahat, readSelection, selectionHash, compareJoulurahat } from '../joulurahat.js';

const read = async name => JSON.parse(await readFile(new URL('../data/' + name + '.json', import.meta.url), 'utf8'));
const snapshot = await read('joulurahat');
const index = indexJoulurahat(snapshot);
const select = values => readSelection(index, new URLSearchParams(values));
const compare = values => compareJoulurahat(index, select(values));

test('reviewed annual totals and the road maintenance lists reconcile separately', () => {
  const sums = index.years.map(({ year, total, rows }) => [
    year, total, rows.filter(row => row.code === '31.10.20').reduce((n, row) => n + row.amount, 0)
  ]);
  assert.deepEqual(sums, [
    [2020, 40_000_000, 12_950_000], [2021, 40_000_000, 17_350_000],
    [2022, 39_550_000, 18_240_000], [2023, 50_000_000, 24_600_000],
    [2024, 50_000_000, 30_895_000], [2025, 50_000_000, 30_055_000],
    [2026, 40_000_000, 19_365_000], [2027, 50_057_000, 26_295_000]
  ]);
  assert.deepEqual(index.years.flatMap(y => y.rows.filter(r => r.unitemised).map(r => [r.year, r.code, r.amount])),
    [[2021, '35.10.52', 100_000]]);
});

test('each report is attributed and every published Treasury drill-down resolves', async () => {
  const budget = await read('budget');
  for (const { year, url, report, rows } of index.years) {
    assert.match(url, /^https:\/\/www\.eduskunta\.fi\/.*\/EDK-\d{4}-AK-\d+$/u);
    assert.ok(report.endsWith(`/${year - 1} vp`));
    const entries = new Set();
    for (const row of rows) {
      assert.match(row.code, /^\d\d\.\d\d\.\d\d$/u);
      assert.ok(row.target.trim() && row.name.trim());
      const key = [row.code, row.target, row.amount].join('|');
      assert.ok(!entries.has(key), key);
      entries.add(key);
      if (year > snapshot.budgetThrough) assert.equal(row.budget, '');
      else {
        const [prefix, route, yr, type, ...codes] = row.budget.split('/');
        assert.deepEqual([prefix, route, yr, type], ['#', 'budget', String(year), 'expense']);
        const level = budgetLevel(budget.years.find(y => y.year === year), type, codes);
        assert.equal(level.node?.code, row.code.replaceAll('.', ''), row.budget);
      }
    }
  }
});

test('comparisons cover non-adjacent years and branches unique to either year', () => {
  const { ranked, selected, comparison, change } = compare({ year: 2022, compare: 2027 });
  assert.equal(selected.year, 2022);
  assert.equal(comparison.year, 2027);
  assert.ok(change < 0);
  assert.equal(ranked.find(g => g.key === '26').selected, 0);
  assert.equal(ranked.find(g => g.key === '26').comparison, 3_010_000);
  for (const key of ['selected', 'comparison']) {
    assert.equal(ranked.reduce((n, g) => n + g[key], 0), key === 'selected' ? selected.total : comparison.total);
  }
  assert.equal(compare({ year: 2027, compare: 2022, branch: '26' }).change, null);
});

test('name, location and item filters update the trend and list across years', () => {
  const filtered = compare({ q: 'KANSANLAHETYS', list: 'all', sort: 'asc' });
  assert.deepEqual(filtered.annual.map(y => y.amount), [0, 0, 0, 0, 400000, 200000, 150000, 150000]);
  assert.deepEqual(filtered.results.map(r => r.amount), [150000, 150000, 200000, 400000]);
  assert.equal(compare({ branch: '31', q: '311020 kajaani', year: 2020 }).selected.amount, 200000);
  assert.equal(compare({ q: '31.10.20', year: 2020, compare: 2021, list: 'compare' }).results.length, 43);
  const none = compare({ q: 'zzzz-unknown', list: 'all' });
  assert.equal(none.results.length, 0);
  assert.equal(none.change, null);
});

test('share comparisons use whole-year totals even for a single budget item', () => {
  const { ranked, selected, comparison } = compare({ measure: 'share', year: 2027, compare: 2026, item: '31.10.20' });
  assert.equal(ranked.length, 1);
  assert.equal(ranked[0].selected, 100 * 26_295_000 / selected.total);
  assert.equal(ranked[0].comparison, 100 * 19_365_000 / comparison.total);
});

test('URLs round trip and invalid selections fall back to two different years', () => {
  const state = select({ year: 2021, compare: 2025, branch: '25', item: '29.80.50', list: 'all', sort: 'name', q: 'ää & ?#', measure: 'share' });
  assert.equal(state.branch, '29');
  assert.deepEqual(select(selectionHash(state).split('?')[1]), state);
  assert.deepEqual(select({ year: '404', branch: 'bad', item: '<unknown>', sort: 'other' }), select({}));
  assert.equal(select({ year: 2020, compare: 2020 }).compare, 2021);
});
