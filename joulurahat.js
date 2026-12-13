import { budgetChange, expenseNames } from './budget-utils.js';

const normalise = value => value.toLocaleLowerCase('fi').normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/[–—‑]/gu, '-');
const sum = rows => rows.reduce((total, row) => total + row.amount, 0);

// One unit of analysis is a report line. A shared allocation can name several beneficiaries.
export function indexJoulurahat(snapshot) {
  const branches = new Set();
  const years = snapshot.years.map(({ year, report, url, items }) => {
    const rows = items.flatMap(({ code, name, allocations }) => {
      const branch = code.slice(0, 2);
      branches.add(branch);
      const path = code.replaceAll('.', '');
      const budget = year <= snapshot.budgetThrough
        ? '#/budget/' + [year, 'expense', branch, path.slice(0, 4), path].join('/') : '';
      const keywords = [code, path, name, ...expenseNames[branch]].join(' ');
      return allocations.map(({ target, amount, unitemised = false }) => ({
        year, branch, code, name, target, amount, unitemised, report, url, budget,
        search: normalise(target + ' ' + keywords)
      }));
    });
    if (!rows.length || rows.some(row => !Number.isSafeInteger(row.amount) || row.amount <= 0))
      throw new Error('Invalid allocation data');
    return { year, report, url, rows, total: sum(rows) };
  }).sort((a, b) => a.year - b.year);
  if (years.length < 2) throw new Error('Missing comparison year');
  return { years, branches: [...branches].sort() };
}

export function readSelection({ years, branches }, params) {
  const find = key => years.find(item => item.year === Number(params.get(key)));
  const selected = find('year') || years.at(-1);
  const comparison = find('compare');
  const fallback = years[years.indexOf(selected) - 1] || years[1];
  const item = params.get('item');
  const code = years.some(y => y.rows.some(row => row.code === item)) ? item : '';
  const branch = code.slice(0, 2) || (branches.includes(params.get('branch')) ? params.get('branch') : '');
  return {
    year: selected.year,
    compare: comparison && comparison !== selected ? comparison.year : fallback.year,
    branch, item: code, q: (params.get('q') || '').slice(0, 150),
    shares: params.get('measure') === 'share',
    list: ['compare', 'all'].includes(params.get('list')) ? params.get('list') : 'year',
    sort: ['asc', 'name'].includes(params.get('sort')) ? params.get('sort') : 'desc'
  };
}

export function selectionHash(state) {
  const params = new URLSearchParams({ year: state.year, compare: state.compare });
  for (const key of ['branch', 'item', 'q']) if (state[key]) params.set(key, state[key]);
  if (state.shares) params.set('measure', 'share');
  if (state.list !== 'year') params.set('list', state.list);
  if (state.sort !== 'desc') params.set('sort', state.sort);
  return '#/budget/joulurahat?' + params;
}

export function compareJoulurahat(index, state) {
  const terms = normalise(state.q).split(/\s+/u).filter(Boolean);
  const annual = index.years.map(entry => {
    const rows = entry.rows.filter(row =>
      (!state.branch || state.branch === row.branch) &&
      (!state.item || state.item === row.code) &&
      terms.every(term => row.search.includes(term)));
    return { ...entry, rows, amount: sum(rows) };
  });
  const selected = annual.find(x => x.year === state.year);
  const comparison = annual.find(x => x.year === state.compare);
  // Use the union, including items visible only in the comparison year.
  const groups = new Map();
  for (const [period, entry] of [['selected', selected], ['comparison', comparison]]) {
    for (const row of entry.rows) {
      const key = state.branch ? row.code : row.branch;
      if (!groups.has(key)) groups.set(key, { key, name: row.name, selected: 0, comparison: 0 });
      groups.get(key)[period] += row.amount;
    }
  }
  const ranked = [...groups.values()].sort((a, b) => b.selected - a.selected || b.comparison - a.comparison);
  // Keep the denominator fixed when narrowing the search or drilling into a branch.
  if (state.shares) for (const group of ranked) {
    group.selected = 100 * group.selected / selected.total;
    group.comparison = 100 * group.comparison / comparison.total;
  }
  const results = state.list === 'all' ? annual.flatMap(y => y.rows)
    : [...(state.list === 'compare' ? comparison : selected).rows];
  results.sort((a, b) => (state.sort === 'name' ? a.target.localeCompare(b.target, 'fi')
    : state.sort === 'asc' ? a.amount - b.amount : b.amount - a.amount) || b.year - a.year);
  return { annual, selected, comparison, ranked, results, change: budgetChange(selected.amount, comparison.amount) };
}
