import { budgetTotals } from './budget-utils.js';

export const POPULATION = 5_652_881;
export const HOUSEHOLDS = 2_870_000;
export const sum = numbers => numbers.reduce((a, b) => a + b, 0);

// Use integer quotas: euro weights × euro totals can exceed Number.MAX_SAFE_INTEGER.
export function hamilton(total, weights) {
  if (!weights.length) return [];
  const denominator = BigInt(sum(weights)) || BigInt(weights.length);
  const equal = weights.every(weight => !weight);
  const quotas = weights.map((weight, i) => {
    const scaled = BigInt(total) * BigInt(equal ? 1 : weight);
    return { i, amount: Number(scaled / denominator), remainder: scaled % denominator };
  });
  const result = quotas.map(q => q.amount);
  const spare = total - sum(result);
  quotas.sort((a, b) => Number(b.remainder - a.remainder));
  for (const q of quotas.slice(0, spare)) result[q.i]++;
  return result;
}

export function budgetModel(year) {
  const { borrowing } = budgetTotals(year);
  const rows = [...year.expense, ...year.income].flatMap(title => {
    const children = title.children?.length ? title.children.slice() : [{...title, code: title.code + '00'}];
    // Some historical titles include a small unclassified balance.
    const extra = title.budget - sum(children.map(i => i.budget));
    if (extra > 0) children.push({ code: title.code + 'xx', budget: extra });
    return children.map(item => ({
      ...item, title: title.code, revenue: year.income.includes(title),
      budget: item.budget - (item.code === '1503' ? borrowing : 0)
    })).filter(item => item.budget > 0);
  });
  const base = Object.fromEntries(rows.map(row => [row.code, row.budget]));
  return { year: year.year, rows, base, values: { ...base }, locked: new Set(), strict: false };
}

export const totalOf = (values, rows) => sum(rows.map(row => values[row.code]));

export function budgetResult({ rows, base, values }) {
  const spending = totalOf(values, rows.filter(r => !r.revenue));
  const revenue = totalOf(values, rows.filter(r => r.revenue));
  const balance = revenue - spending;
  const delta = balance - sum(rows.map(r => base[r.code] * (r.revenue ? 1 : -1)));
  return { spending, revenue, balance, delta };
}

function distribute(model, rows, total, weights = model.values) {
  const amounts = hamilton(total, rows.map(row => weights[row.code]));
  rows.forEach(({ code }, i) => { model.values[code] = amounts[i]; });
}

export function adjust(model, code, target, group) {
  const { rows, values, locked, strict } = model;
  const members = group || rows.filter(r => r.code.startsWith(code));
  const selected = members.filter(r => !locked.has(r.code));
  if (!selected.length || !Number.isSafeInteger(target)) return;
  const fixed = members.filter(r => locked.has(r.code));
  let amount = Math.max(0, target - totalOf(values, fixed));
  if (strict && !selected[0].revenue) {
    const pool = rows.filter(r => !r.revenue && !members.includes(r) && !locked.has(r.code));
    if (!pool.length) return;
    const available = totalOf(values, pool) + totalOf(values, selected);
    amount = Math.min(amount, available);
    distribute(model, pool, available - amount, totalOf(values, pool) ? values : model.base);
  }
  distribute(model, selected, amount, totalOf(values, selected) ? values : model.base);
}

export function balancedModel(year) {
  const model = budgetModel(year);
  const variable = model.rows.filter(row => !row.revenue && row.title !== '36');
  const interest = model.rows.filter(row => row.title === '36');
  distribute(model, variable, budgetResult(model).revenue - totalOf(model.values, interest));
  return model;
}

// The original 2023 budget was enacted in 2022. Use complete annual CPI data through 2025.
export function previousTerm(year, previous) {
  const model = budgetModel(year);
  const price = 1.016 * 1.003;
  const borrowing = budgetTotals(previous, 'original').borrowing;
  for (const title of [...previous.expense, ...previous.income]) {
    const rows = model.rows.filter(row => row.title === title.code);
    const target = Math.round((title.original - (title.code === '15' ? borrowing : 0)) * price);
    const original = Object.fromEntries(rows.map(({ code }) => [code,
      Math.max(0, title.children.find(row => row.code === code)?.original || 0)]));
    distribute(model, rows, target, totalOf(original, rows) ? original : model.base);
  }
  return model;
}

export function benchmark(model, years) {
  const titles = [...new Set(model.rows.map(row => row.title))];
  const amounts = titles.map(code => totalOf(model.values, model.rows.filter(row => row.title === code)));
  return years.map(year => {
    const actual = budgetModel(year);
    const difference = sum(titles.map((code, i) =>
      Math.abs(amounts[i] - totalOf(actual.base, actual.rows.filter(row => row.title === code)))));
    return { year: year.year, difference };
  }).sort((a, b) => a.difference - b.difference)[0];
}

export function sandboxLink({ year, base, values }) {
  const deltas = Object.keys(base).filter(code => values[code] !== base[code])
    .map(code => code + ':' + (values[code] - base[code])).join(',');
  return '#/tools/budget-game?year=' + year + (deltas ? '&d=' + deltas : '');
}

export function restoreBudget(year, deltas) {
  const model = budgetModel(year);
  if (!deltas) return model;
  const seen = new Set();
  for (const token of deltas.split(',')) {
    const [code, amount] = token.split(':');
    const value = model.base[code] + Number(amount);
    if (!/^\d{2}(?:\d{2}|xx):-?\d+$/.test(token) || seen.has(code) ||
        !Number.isSafeInteger(value) || value < 0 || value > 1e12) return null;
    model.values[code] = value;
    seen.add(code);
  }
  return model;
}
